---
id: board-card-filters
title: Filtros do quadro por estado, ciclo e PR
status: done
value: alto
effort: M
audience: time
phase: 3
area: [apps/app, packages/kanban-contract]
depends_on: []
contends_on: []
feature: board-card-filters
updated: 2026-12-20
---

# Filtros do quadro por estado, ciclo e PR

> **Resumo**
> - **O quê:** O quadro e a lista aceitam filtrar cards por estado, de quem é a vez, ciclo e situação da PR, e guardam o filtro na URL.
> - **Por quê:** Com dezenas de cards, achar "o que espera por mim" ou "o que falhou" exige olhar coluna por coluna; a busca só acha por texto.
> - **Status:** `done` · valor alto · esforço M · time
> - **Próximo passo:** entregue na branch `feat/board-card-filters`; aguarda o merge da PR

## Problema

O board já calcula de quem é a vez de cada card e mostra, na lista de boards, quantos cards esperam por você. Dentro do quadro, porém, não há como isolar esses cards. Quem coordena um ciclo com muitas specs não consegue separar os que falharam ou os que esperam PR, e a saída hoje é rolar as colunas.

## O que já existe no repo

- `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardSearchDialog.tsx`: busca por texto; não filtra por estado.
- `packages/kanban-contract/src/run.ts:349`: `cardTurn` já diz de quem é a vez do card (`you`, `runner` ou `waiting_runner`), e o quadro usa isso em `BoardCardItem.tsx` e `CardNextStep.tsx`.
- `packages/kanban-contract/src/cardState.ts:7`: os estados do card (`idle`, `queued`, `running`, `waiting_input`, `failed`).
- `packages/sdk/src/types/board/card.ts:138`: o card já traz `pullRequest` e `cycleId`, então PR e ciclo não pedem dado novo.
- `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardWaitingCounts.tsx`: conta o que espera, mas só no cartão do board na lista de boards (`BoardCard.tsx:53`), sem filtrar o quadro.
- `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(pages)/[id]/BoardClient.tsx:439`: os cards chegam numa só chamada (`useListBoardCards`) e alimentam as duas visões, quadro e `BoardListView.tsx`, alternadas por `BoardViewToggle.tsx`.
- **Lacuna:** nenhum filtro de estado, vez, ciclo ou PR sobre a lista de cards.

## Referências

- [Filtering projects — GitHub Docs](https://docs.github.com/en/issues/planning-and-tracking-with-projects/customizing-views-in-your-project/filtering-projects) (consultado em 2026-12-19): filtros de campos diferentes combinam em E; valores do mesmo campo, em OU.

## Proposta — corte de MVP

- [ ] Barra de filtros no quadro e na lista: vez (você / runner), estado (rodando, aguardando, falhou, PR aberta) e ciclo.
- [ ] Filtro na query string: recarregar a página ou colar o link mantém o recorte.
- [ ] Contagem de cards filtrados por coluna e botão para limpar.
- [ ] Função pura de filtro em `@repo/kanban-contract`, usada pelas duas visões.

### Fora do corte

- Visões salvas por pessoa.
- Filtro por texto livre (a busca ⌘K já cobre).
- Filtros no mobile além de um sheet simples.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| kanban-contract | `filterCards(cards, filter)` e o tipo do filtro. |
| sdk | nenhum |
| api | nenhum: o filtro roda sobre os cards já carregados. |
| app | barra de filtros, estado na URL, contagem por coluna. |
| Infra/env | nenhuma |

## Riscos e trade-offs

- O filtro roda no cliente e só vale para os cards carregados. Hoje a rota de cards devolve tudo numa chamada; se um dia ela paginar, o recorte fica incompleto e o filtro terá de ir para a API.

## Sinais de pronto

- Abrir `?vez=voce&estado=falhou` mostra só esses cards nas duas visões.
- Teste de unidade cobre a combinação E entre campos e OU dentro de um campo.

## Perguntas em aberto

- Visão salva entra já? **Recomendação:** não; só a URL. Nenhuma seção depende dessa resposta, porque o corte acima já assume só a URL.

## Entrega

Fechada em 2026-12-20 na branch `feat/board-card-filters`, depois do `/test` (17 de 17 critérios aprovados, sem defeito da tarefa). Os quatro itens do corte estão no código; caminhos de `apps/app` abaixo relativos a `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/`:

- Barra de filtros com vez, estado e ciclo, nas duas visões: `(components)/BoardCardFilters.tsx`, montada em `(pages)/[id]/BoardClient.tsx`, usada por `BoardColumns.tsx` e `BoardListView.tsx`.
- Filtro na query string (`?vez=&estado=&ciclo=`, com `replaceState`): `(components)/boardCardFilterParams.ts`. Recarregar mantém o recorte; medido no `/test`.
- Contagem "N de M" por coluna e botão "Limpar filtros": `(components)/filterGroupedBoard.ts`, `boardColumnTitle.ts` e o bloco `board.filters` de `packages/internationalization/translations/apps/app/pages/common/boards.ts`.
- Função pura `filterCards` em `packages/kanban-contract/src/cardFilter.ts`, com testes de E entre campos e OU dentro do campo.

Ficaram 🔒: "Sua vez" por membro (o board de teste tinha um só membro). Ficam abertos, como follow-up: Descartados recolhido sem o "de M", singular em "N de M card", seções vazias repetidas na lista filtrada e o fundo do detalhe em janela sem o filtro.
