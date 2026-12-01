---
id: adicionar-uma-barra-de-pesquisa
title: Busca no board com atalho de teclado
status: proposed
value: médio
effort: P
audience: time
phase: 3
area: [apps/app, packages/internationalization]
depends_on: []
contends_on: ["apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardSectionNav.tsx"]
feature: null
updated: 2026-12-01
---

# Busca no board com atalho de teclado

> **Resumo**
> - **O quê:** uma busca aberta por atalho de teclado em qualquer tela do board, que acha cards, descobertas e ciclos, mostra um ícone por tipo e, ao escolher um resultado, abre a página dele.
> - **Por quê:** hoje, para chegar a um card, a pessoa rola as colunas ou a lista; para uma descoberta ou um ciclo, abre a seção e procura na tabela. Com dezenas de cards isso toma tempo a cada clique.
> - **Status:** `proposed` · valor médio · esforço P · time
> - **Próximo passo:** aguardando as respostas das perguntas em aberto

## Problema

O board não tem busca. Cards ficam espalhados pelas colunas (ou pela visão Lista), descobertas e ciclos
ficam em seções próprias, cada uma com sua tabela. Quem sabe o nome do que quer ainda precisa lembrar em
que seção aquilo mora e procurar com os olhos. Conforme o board acumula specs entregues, descobertas
antigas e ciclos encerrados, o caminho fica mais longo. Sem busca, a navegação continua dependendo de
rolar e abrir seção por seção.

## O que já existe no repo

- `packages/design-system/components/ui/command.tsx`: `Command`, `CommandDialog`, `CommandInput`,
  `CommandList`, `CommandGroup` e `CommandItem` sobre o `cmdk` (`packages/design-system/package.json:16`).
  Nenhuma tela do `apps/app` usa esses componentes hoje.
- `packages/design-system/components/ui/kbd.tsx`: componente para mostrar a tecla do atalho.
- `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useListBoardCards.tsx`: a lista
  de cards do board já fica em cache no React Query, com leitura incremental por revisão
  (`fetchBoardCards`). Cada `CardDTO` tem `slug`, `title`, `lane`, `stageKey` e `state`
  (`packages/sdk/src/types/board/card.ts:84-104`).
- `.../(hooks)/useListBoardDiscoveries.tsx` e `.../(hooks)/useListBoardCycles.tsx`: listas completas de
  descobertas e ciclos do board, sem paginação (`apps/api/(shared)/repositories/discovery.repository.ts:72`,
  `apps/api/(shared)/repositories/cycle.repository.ts:91`).
- Descoberta e ciclo **não têm título**. A descoberta tem `focus`, `context`, `createdAt` e o contador de
  propostas (`packages/sdk/src/types/board/discovery.ts:40-56`); a tela de histórico a identifica pelo foco
  e pela data (`.../(components)/DiscoveryHistory.tsx:25,51`). O ciclo tem `items` (cada um com `slug` e
  `title` da spec), `status`, `startedByLogin` e `createdAt` (`packages/sdk/src/types/board/cycle.ts:22-37`);
  a lista de ciclos mostra data, quantidade de specs, status e quem iniciou
  (`.../(pages)/[id]/cycles/BoardCyclesClient.tsx:55-95`).
- Destinos já existem: `boards/[id]/cards/[slug]`, `boards/[id]/discoveries/[discoveryId]` e
  `boards/[id]/cycles/[cycleId]`.
- `.../(components)/BoardSectionNav.tsx`: a navegação de seções que aparece em todas as telas do board.
  É o lugar natural para o gatilho visível da busca.
- **Lacuna:** não há busca, nem atalho de teclado global, nem um rótulo textual para descoberta e ciclo
  que sirva de alvo de busca.

## Referências

- `cmdk`, base do `CommandDialog` do design system: https://github.com/pacocoursey/cmdk
- Atalho `⌘K`/`Ctrl+K` como convenção de paleta de busca em ferramentas do mesmo tipo (Linear, GitHub,
  Vercel). Convenção de uso, sem número de prevalência medido aqui.

## Proposta — corte de MVP

- [ ] Um atalho de teclado abre a busca em qualquer tela de um board (ver pergunta 2). `Esc` fecha.
- [ ] Um gatilho visível na navegação do board abre a mesma busca e mostra o atalho; no celular, sem
      teclado físico, é o único caminho (ver pergunta 3).
- [ ] A busca cobre o board aberto (ver pergunta 1) e lista três grupos: cards, descobertas e ciclos,
      cada um com um ícone próprio, igual em todos os resultados do mesmo tipo.
- [ ] Cards casam pelo título e pelo slug; o resultado mostra a coluna ou etapa atual.
- [ ] Descobertas e ciclos casam pelo rótulo definido na pergunta 4; o resultado mostra a data e o status.
- [ ] `Enter` ou clique no resultado abre a página do alvo e fecha a busca. Setas navegam entre
      resultados.
- [ ] Sem texto digitado, a busca mostra os itens mais recentes de cada grupo; sem resultado, mostra um
      estado vazio com texto do dicionário.
- [ ] Toda a busca roda no cliente, sobre as listas que o app já lê da API. Nenhuma rota nova.
- [ ] Todo texto visível (placeholder, títulos de grupo, `aria-label`, estado vazio, dica do atalho) vem
      do `@repo/internationalization`.

### Fora do corte

- Buscar dentro do texto da spec, dos comentários ou da linha do tempo de um card: exige índice de texto
  na API e não cabe num corte P.
- Ações na busca ("criar card", "iniciar ciclo", "trocar tema"): a paleta de comandos pode vir depois,
  sobre o mesmo componente.
- Busca entre todos os boards da pessoa, se a resposta da pergunta 1 for "só o board aberto".
- Propostas de uma descoberta como resultado próprio: só chegam no detalhe da descoberta, e trazê-las
  para a lista custa uma leitura por descoberta.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | nenhum |
| `packages/sdk` | nenhum; usa `boardCard`, `boardDiscovery` e `boardCycle` como estão |
| `apps/api` | nenhum |
| `apps/app` | componente de busca no layout das telas do board, gatilho na `BoardSectionNav`, rótulos de descoberta e ciclo reaproveitando `discoveryLabels.ts` |
| `packages/internationalization` | bloco novo de textos da busca em `boards.ts` |
| Infra/env | nenhum |

## Riscos e trade-offs

- Abrir a busca numa tela que ainda não leu descobertas ou ciclos dispara essas duas leituras. Com a
  leitura só ao abrir a busca (e o cache do React Query depois), o custo do Firestore fica restrito a
  quem usa a busca. Ver o orçamento de leitura em `docs/features/firestore-read-budget/spec.md`.
- `⌘K`/`Ctrl+K` conflita com a barra de endereço em alguns navegadores (Firefox usa `Ctrl+K` para a busca
  do navegador). O handler precisa chamar `preventDefault` só dentro do app.
- O atalho não pode disparar enquanto a pessoa digita num campo (spec nova, formulário de configuração),
  se a resposta da pergunta 2 incluir uma tecla simples como `/`.

## Sinais de pronto

- Numa tela qualquer do board, o atalho abre a busca; digitar parte do título de um card e apertar `Enter`
  abre a página do card.
- Uma descoberta e um ciclo aparecem pelo rótulo escolhido, cada um com seu ícone, e abrem a página de
  detalhe.
- No celular, o gatilho visível abre a busca e o resultado navega do mesmo jeito.
- A busca funciona em tema claro e escuro e passa no `pnpm check`.

## Perguntas em aberto

1. **Abrangência**: a busca cobre só o board aberto ou todos os boards da pessoa? Afeta o corte de MVP,
   o "Fora do corte" e o impacto na API (todos os boards exigiria uma rota nova).
   **Recomendação:** só o board aberto.
2. **Atalho**: `⌘K`/`Ctrl+K`, `/` ou os dois? Afeta o corte de MVP e o terceiro risco.
   **Recomendação:** `⌘K` no macOS e `Ctrl+K` nos outros sistemas.
3. **Gatilho visível**: campo com cara de barra de busca na navegação do board, só um ícone de lupa, ou
   nenhum gatilho (só atalho)? Afeta o corte de MVP e o impacto no `apps/app`.
   **Recomendação:** campo compacto na navegação do board, com o atalho escrito ao lado; vira ícone no
   celular.
4. **Rótulo de descoberta e ciclo**: como cada um aparece e por qual texto é encontrado? Afeta o corte de
   MVP e o impacto no `apps/app`. **Recomendação:** descoberta pelo foco e pelo contexto, com a data;
   ciclo pelos títulos das specs que ele leva, com a data e o status.
