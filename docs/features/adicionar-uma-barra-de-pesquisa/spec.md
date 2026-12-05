---
id: adicionar-uma-barra-de-pesquisa
title: Busca no board com atalho de teclado
status: done
value: médio
effort: P
audience: time
phase: 3
area: [apps/app, packages/internationalization]
depends_on: []
contends_on: ["apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardSectionNav.tsx"]
feature: adicionar-uma-barra-de-pesquisa
updated: 2026-12-03
---

# Busca no board com atalho de teclado

> **Resumo**
> - **O quê:** uma busca aberta por `⌘K`/`Ctrl+K` ou por um campo na navegação do board, que acha cards, descobertas e ciclos do board aberto, mostra um ícone por tipo e, ao escolher um resultado, abre a página dele.
> - **Por quê:** hoje, para chegar a um card, a pessoa rola as colunas ou a lista; para uma descoberta ou um ciclo, abre a seção e procura na tabela. Com dezenas de cards isso toma tempo a cada clique.
> - **Status:** `done` em 2026-12-03 · valor médio · esforço P · time. Entregue pela PR #33 (merge `a3947ba`, 2026-12-02).
> - **Próximo passo:** nenhum nesta spec. Os 🔒 (Firefox, teclado não latino) estão na seção "Entrega".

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
  (`packages/sdk/src/types/board/card.ts:84-105`).
- `.../(hooks)/useListBoardDiscoveries.tsx` e `.../(hooks)/useListBoardCycles.tsx`: listas completas de
  descobertas e ciclos do board, sem paginação (`apps/api/(shared)/repositories/discovery.repository.ts:72`,
  `apps/api/(shared)/repositories/cycle.repository.ts:91`).
- Descoberta e ciclo **não têm título**. A descoberta tem `focus` (um valor fixo de `DiscoveryFocus`,
  `packages/kanban-contract/src/discovery.ts:19`), `context` em texto livre, `createdAt` e o contador de
  propostas (`packages/sdk/src/types/board/discovery.ts:40-56`); a tela de histórico a identifica pelo foco
  e pela data (`.../(components)/DiscoveryHistory.tsx:25,51`), com o rótulo do foco vindo de
  `.../(components)/discoveryLabels.ts`. O ciclo tem `items` (cada um com `slug` e `title` da spec),
  `status`, `startedByLogin` e `createdAt` (`packages/sdk/src/types/board/cycle.ts:12-37`); a lista de
  ciclos mostra data, quantidade de specs, status e quem iniciou
  (`.../(pages)/[id]/cycles/BoardCyclesClient.tsx:55-95`).
- Destinos já existem: `boards/[id]/cards/[slug]`, `boards/[id]/discoveries/[discoveryId]` e
  `boards/[id]/cycles/[cycleId]`.
- `.../(components)/BoardSectionNav.tsx`: a navegação de seções que aparece em todas as telas do board.
  É onde fica o campo que abre a busca.
- **Lacuna:** não há busca, nem atalho de teclado global, nem um rótulo textual para descoberta e ciclo
  que sirva de alvo de busca.

## Referências

- `cmdk`, base do `CommandDialog` do design system: https://github.com/pacocoursey/cmdk
- Atalho `⌘K`/`Ctrl+K` como convenção de paleta de busca em ferramentas do mesmo tipo (Linear, GitHub,
  Vercel). Convenção de uso, sem número de prevalência medido aqui.

## Proposta — corte de MVP

- [ ] `⌘K` no macOS e `Ctrl+K` nos outros sistemas abrem a busca em qualquer tela de um board. `Esc` fecha.
- [ ] A navegação do board (`BoardSectionNav`) tem um campo compacto com cara de barra de busca e o atalho
      escrito ao lado; clicar nele abre a mesma busca. No celular o campo vira um ícone de lupa, que é o
      único caminho sem teclado físico.
- [ ] A busca cobre só o board aberto e lista três grupos: cards, descobertas e ciclos, cada um com um
      ícone próprio, igual em todos os resultados do mesmo tipo.
- [ ] Cards casam pelo título e pelo slug; o resultado mostra a coluna ou etapa atual.
- [ ] Descobertas casam pelo rótulo do foco e pelo texto do contexto; o resultado mostra o foco, a data e
      o status.
- [ ] Ciclos casam pelos títulos das specs que levam; o resultado mostra a data, o status e as specs
      (ou a quantidade delas, quando não couberem).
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
- Busca entre todos os boards da pessoa: exigiria uma rota nova na API para juntar as listas.
- Tecla `/` como segundo atalho: conflita com a digitação em campos de texto e não entrou no corte.
- Propostas de uma descoberta como resultado próprio: só chegam no detalhe da descoberta, e trazê-las
  para a lista custa uma leitura por descoberta.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | nenhum |
| `packages/sdk` | nenhum; usa `boardCard`, `boardDiscovery` e `boardCycle` como estão |
| `apps/api` | nenhum |
| `apps/app` | componente de busca no layout das telas do board, campo na `BoardSectionNav` (ícone no celular), rótulos de descoberta reaproveitando `discoveryLabels.ts` |
| `packages/internationalization` | bloco novo de textos da busca em `boards.ts` |
| Infra/env | nenhum |

## Riscos e trade-offs

- Abrir a busca numa tela que ainda não leu descobertas ou ciclos dispara essas duas leituras. Se a
  leitura acontecer só ao abrir a busca (e o cache do React Query cobrir as aberturas seguintes), o custo
  do Firestore fica restrito a quem usa a busca. Ver o orçamento de leitura em
  `docs/features/firestore-read-budget/spec.md`.
- `Ctrl+K` conflita com a busca do navegador no Firefox. O handler precisa chamar `preventDefault` só
  quando o foco está dentro do app.
- Um campo na `BoardSectionNav` disputa espaço com as abas de seção em telas estreitas; por isso ele vira
  ícone no celular.

## Sinais de pronto

- Numa tela qualquer do board, `⌘K`/`Ctrl+K` abre a busca; digitar parte do título de um card e apertar
  `Enter` abre a página do card.
- Digitar uma palavra do contexto de uma descoberta, ou o título de uma spec que um ciclo levou, mostra
  esse item com o ícone do tipo, e escolhê-lo abre a página de detalhe.
- No celular, o ícone de lupa na navegação abre a busca e o resultado navega do mesmo jeito.
- A busca funciona em tema claro e escuro e passa no `pnpm check`.

## Perguntas em aberto

Nenhuma. Decisões tomadas em 2026-12-02:

1. **Abrangência:** só o board aberto.
2. **Atalho:** `⌘K` no macOS e `Ctrl+K` nos outros sistemas.
3. **Gatilho visível:** campo compacto na navegação do board, com o atalho ao lado; ícone no celular.
4. **Rótulo de descoberta e ciclo:** descoberta pelo foco e pelo contexto, com a data; ciclo pelos títulos
   das specs que ele leva, com a data e o status.

## Entrega

Conferida em 2026-12-03 pelo `/spec --sync` completo, depois do merge da PR #33 (`a3947ba`). O fechamento na branch
não rodou, então a auditoria arquivou a spec. Os nove itens do corte estão no código. Caminhos abaixo relativos a
`apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/`:

- Atalho `⌘K`/`Ctrl+K` em `(components)/BoardSearchProvider.tsx:22-39`, montado para todas as telas do board em
  `(pages)/[id]/layout.tsx:17`; a plataforma vem do servidor (`apps/app/lib/server/shortcutPlatform.ts:6`).
- Campo na navegação em `(components)/BoardSectionNav.tsx:133` e `BoardSearchTrigger.tsx:25-37`, com só a lupa abaixo de `sm`.
- Três grupos com ícone por tipo em `BoardSearchDialog.tsx:48-55` e `:115-152`; regras de busca e rótulos de card,
  descoberta e ciclo em `boardSearchItems.ts:42-66`, `:84`, `:98-111` e `:125-141`.
- Consulta vazia com os itens mais recentes (`boardSearchItems.ts:153-157`) e estado vazio (`BoardSearchDialog.tsx:188-199`).
- Nenhuma rota nova; textos em `packages/internationalization/translations/apps/app/pages/common/boards.ts:142-163`.

O `/test` passou com 1120 testes no app, nas dez telas, em claro, escuro e 390 px. Ficaram 🔒: `Ctrl+K` no Firefox (só
havia Chromium), teclado com layout não latino (o atalho compara `event.key`) e meio pixel no sublinhado da aba ativa a
390 px.

Desvios em relação ao texto da spec:

- A spec dizia que a `BoardSectionNav` aparece em todas as telas do board. Ela não aparece no detalhe do card, no
  detalhe do ciclo nem em Novo ciclo; nessas três o plano deixou só o atalho (decisão D2). No celular, sem teclado,
  essas telas ficam sem como abrir a busca. A spec estava errada sobre a navegação; a lacuna no celular fica
  registrada no `AUDIT.md`.
- Acima do pedido: busca sem acento, ciclo também pelo slug, estados de carregando, board vazio e erro parcial, e
  limite de 5 resultados sem texto e 8 com texto. A coluna de data e status some abaixo de `sm`.
- As âncoras de "O que já existe no repo" descrevem o código antes da entrega e não foram atualizadas.
