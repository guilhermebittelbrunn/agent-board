---
id: melhoras-na-visualizacao-do-board
title: '"Não prontas" vira coluna do board'
status: done
value: médio
effort: P
audience: time
phase: 2
area: [apps/app, packages/internationalization]
depends_on: []
contends_on: ["apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/groupCardsByColumn.ts", "apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/NotReadyCards.tsx", "apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(pages)/[id]/BoardClient.tsx"]
feature: melhoras-na-visualizacao-do-board
updated: 2026-12-03
---

# "Não prontas" vira coluna do board

> **Resumo**
> - **O quê:** as specs do backlog que ainda não entram na fila passam a ter uma coluna própria no kanban e uma seção própria no modo lista, em vez de uma seção recolhida embaixo do board.
> - **Por quê:** com muitos cards, as colunas crescem e "Não prontas" vai parar no fim da página, onde ninguém rola até ver. Quem precisa aprovar uma spec não sabe que ela está esperando.
> - **Status:** `done` em 2026-12-03 · valor médio · esforço P · time. Entregue pela PR #26 (merge `78a3ac6`, 2026-12-02).
> - **Próximo passo:** nenhum nesta spec.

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

- Specs fora da fila e aprovação pelo painel: [`backlog-approval`](../backlog-approval/spec.md).
- Modo lista e agrupamento das não prontas: [`melhorar-a-organizacao-de-status`](../melhorar-a-organizacao-de-status/spec.md).
- Regra de prontidão: [`docs/board/IMPORT.md`](../../board/IMPORT.md), passo 6.
- Referência visual do board: [`docs/design/README.md`](../../design/README.md) e
  [`docs/board/SCREENS.md`](../../board/SCREENS.md).

## Proposta — corte de MVP

- [ ] No kanban, "Não prontas" é uma coluna entre Rascunhos e Tarefas, com título e contagem no topo, como as
      outras.
- [ ] A seção recolhida embaixo do board deixa de existir.
- [ ] Dentro da coluna, os cards seguem agrupados por motivo, na ordem de hoje, com o grupo Entregues
      recolhido.
- [ ] Cada card da coluna mostra título, selo do status da spec, o motivo do bloqueio e, quando a spec pode
      ser aprovada e a pessoa tem permissão, o botão Aprovar. Aprovar leva o card para o fim de Tarefas, como
      hoje.
- [ ] Ninguém arrasta card para dentro ou para fora da coluna, e o menu do card não oferece mover nem
      reordenar. A saída é aprovar a spec ou corrigir o arquivo no repositório e sincronizar.
- [ ] Sem card não pronto, a coluna não aparece, nem vazia nem com dica.
- [ ] No modo lista, "Não prontas" vira uma seção na mesma posição da coluna, aberta, com os mesmos grupos.
- [ ] A página do card mostra "Não prontas" como coluna do card não pronto, como já faz.
- [ ] No kanban, cada coluna tem altura máxima e rola por dentro, para o título e a contagem de todas
      ficarem à vista com o board cheio. Vale para todas as colunas, não só para "Não prontas".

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
| `apps/app` | Coluna "Não prontas" no kanban e seção no modo lista; fim da seção recolhida embaixo; altura máxima com rolagem em todas as colunas |
| `packages/internationalization` | Nenhuma chave nova prevista: título, contagem, grupos e Aprovar já estão no bloco `board.notReady`. Só muda se o texto da dica (`hint`) não couber no topo da coluna |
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

## Decisões

Respondidas no board em 2026-11-29.

1. **Posição:** entre Rascunhos e Tarefas, no kanban e no modo lista. É o caminho da spec: rascunho,
   aguardando, na fila.
2. **Coluna vazia:** escondida. Não gasta largura quando o backlog está todo pronto, e por isso não precisa de
   chave de tradução nova.
3. **Altura das colunas:** entra no corte. Toda coluna do kanban tem altura máxima e rola por dentro, o que
   traz o risco de arrastar descrito acima.
4. **Organização na coluna:** os grupos por motivo continuam, com Entregues recolhido, porque separam o que dá
   para aprovar do que está bloqueado.

## Perguntas em aberto

Nenhuma.

## Entrega

Conferida em 2026-12-03 pelo `/spec --sync` completo. A PR #26 foi mergeada em 2026-12-02 (`78a3ac6`) sem o fechamento
na branch, e a spec ficou em `specs/` como `in-progress` (achado A31). Os nove itens do corte estão no código. Caminhos
relativos a `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/`:

- Coluna derivada `NotReadyColumn` entre Rascunhos e Tarefas, só quando há card: `(components)/groupCardsByColumn.ts:17`,
  `:103-108` e `:106`; título e contagem em `BoardColumn.tsx:130-148`.
- Seção de baixo removida: `(pages)/[id]/BoardClient.tsx:180-207` só tem as colunas.
- Grupos por motivo, Entregues recolhida: `NotReadyCards.tsx:128-158`. Aprovar leva ao fim de Tarefas
  (`apps/api/app/(routes)/boards/[id]/cards/[slug]/spec/approve/route.ts:39`).
- Sem arraste nem menu de mover: `groupCardsByColumn.ts:141-148`.
- Modo lista com a seção aberta: `BoardListView.tsx:202-209` e `:254`. Página do card com a coluna "Não prontas":
  `(pages)/[id]/cards/[slug]/CardDetailClient.tsx:81-90`.
- Altura máxima com rolagem interna: `BoardColumn.tsx:16`, `:111` e `:166`.

O `/test` passou com 806 testes no app, 1232 na API e o `pnpm test` da raiz. Ficaram 🔒 o arraste real com mouse até o
fim de Tarefas cheia (limite do Chromium headless) e o sumiço da coluna depois de aprovar o último card, provado só em
teste de unidade. 🟡 sem bloqueio: com o aviso de arquivos do backlog que não viraram card, o desconto de 18rem da altura
máxima fica curto e a página rola 131 px.

Desvio: entrou a chave `notReadyHint` (`boards.ts:194`), um subtítulo curto no cabeçalho da coluna; a spec previa
nenhuma chave nova. As âncoras de "O que já existe no repo" descrevem o código antes da entrega.
