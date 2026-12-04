# Handoff do develop: ícone de quem age e selo de ciclo pendente

Só `apps/app` e `packages/internationalization` mudaram, como o plano previa. Não há SDK, API nem
`error.code` novo, então `apiErrors` não foi tocado. Nada foi commitado.

## Blueprint → arquivos

Pasta base: `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/`.

| Item do plano | Arquivos |
|---|---|
| Tabelas de vez (`turnActor`) | `(components)/turnActor.ts` (novo) |
| Ícone robô/pessoa | `(components)/TurnActorIcon.tsx` (novo) |
| Ícone nos selos de card | `(components)/CardTurnBadge.tsx` (robô em `running`, no lugar do relógio nas esperas, pessoa em `your_turn`; `ClockIcon` saiu), `(components)/CardStateBadge.tsx` (cobre "Falhou", "Parado" e a tabela de progresso do ciclo) |
| Ícone nos três selos de rascunho | `(components)/DraftCardControls.tsx`, `(components)/BoardListView.tsx` (`RowBadges`), `(components)/SpecDraftDetail.tsx` |
| Derivação do ciclo pendente | `(components)/cardCycleMark.ts` (novo: `pendingCycleBySlug`, `cardCycleMark`, `CardCycleLink`) |
| Selo de ciclo como link | `(components)/CycleBadge.tsx` (novo; saiu de `BoardCardItem.tsx`), `(components)/BoardCardItem.tsx` (prop `cycleLink`) |
| Passagem do link até a UI | `(components)/BoardColumns.tsx` e `(components)/BoardListView.tsx` (prop `cycleLinkOf`), `(pages)/[id]/BoardClient.tsx` (`useListBoardCycles` + `useMemo` + `cycleLinkOf`) |
| Aviso no diálogo de disparo | `(components)/TriggerStageDialog.tsx` (prop `cycles`, componente interno `CycleQueueNotice`), `(components)/useStageRunDialogs.tsx` (lê os ciclos e repassa) |
| i18n | `packages/internationalization/translations/apps/app/pages/common/boards.ts`: `board.card.cycleBadgePending` e `trigger.cyclePending`, com o texto do plano |
| Docs | `docs/design/README.md`: uma frase no item "Card no quadro" |

Testes (todos em `apps/app/__tests__/`): `turnActor.test.ts`, `cardCycleMark.test.ts`,
`cardTurnBadge.test.tsx` e `cycleBadge.test.tsx` (novos); `triggerStageDialog.test.tsx`,
`boardListView.test.tsx` e `draftCardControls.test.tsx` (estendidos).

## Contrato e raio de impacto

Nenhum DTO ou action mexido. `BoardCardItem`, `BoardColumns`, `BoardListView` e `TriggerStageDialog` ganharam
props opcionais (`cycleLink`, `cycleLinkOf`, `cycles`), então os chamadores que não passam nada continuam
iguais. O `CardStateBadge` agora desenha ícone, o que muda também a tabela de progresso do ciclo
(`CycleProgressTable.tsx:64`) sem edição nela. `useStageRunDialogs` passa a chamar `useListBoardCycles`, então
o detalhe do card (`CardDetailClient.tsx`) também ganha o aviso e uma leitura da lista de ciclos.

## Códigos de erro novos

Nenhum.

## Desvios do plano

- `CycleQueueNotice` é um componente interno do `TriggerStageDialog.tsx`; o plano calculava `pendingInCycle`
  dentro do `TriggerStageDialog`. O Biome barrou a função por complexidade cognitiva 16 (máximo 15) e o
  parágrafo do aviso foi extraído. O comportamento é o do plano.
- O teste de `boardListView` não checa "sem ícone em Concluído": a seção Concluído nasce recolhida
  (`defaultOpen` falso) e o selo de vez já não é desenhado nessa lane, então ficou só a asserção do robô.

## Decisões em aberto e bloqueios

Nenhuma. As decisões técnicas seguem as 13 do plano.

## Validação (comandos rodados)

- `pnpm --filter app typecheck`: sem erro.
- `pnpm --filter @repo/internationalization typecheck`: sem erro.
- `pnpm check`: sem erro (1180 arquivos).
- `pnpm --filter app test`: 132 arquivos, 1154 testes passando.
- `pnpm --filter @repo/internationalization test`: 4 arquivos, 33 testes passando.
- `apiErrors`: não rodei `test apiErrorCodes` porque nenhum `error.code` foi criado.
- `pnpm test` da raiz não foi rodado; só os workspaces afetados.

O que os testes de unidade provam (jsdom, sem emulador): as três tabelas de ator, a derivação do ciclo
pendente (ciclo `running` e `queued` marcam; item `running`/`done`/`skipped`/`failed` e ciclo
`finished`/`stopped` não; `card.cycleId` vence), robô/pessoa/nada e ausência de relógio no `CardTurnBadge`,
o aviso no diálogo (aparece em `drag` e `rerun`, some com item `running`, ciclo `finished` ou `cycleId` no
card, e confirmar chama `onConfirm`), e o link do selo para `/boards/<id>/cycles/<cycleId>` com
`draggable="false"`.

## A verificar no `/test`

Nenhuma destas foi medida; não subi app nem browser.

1. Ícone e texto lado a lado em coluna estreita e em 375 px, com runner de nome longo: o ícone mantém o
   tamanho e o texto trunca. Repro: runner com nome de 40+ caracteres, card em `running`.
2. Contraste do ícone nos selos `neutral` e `info` no tema escuro (o ícone herda a cor do texto do selo).
3. Selo "Ciclo · na fila" desde a criação do ciclo, com `concurrency: 1` e três specs; troca para "Ciclo" em
   até um polling; sumiço ao parar o ciclo ou pular o item (hoje só a derivação pura foi testada).
4. Arrastar o card pelo selo de ciclo não navega. O teste de unidade só confere `draggable="false"` e que o
   `dragstart` não é cancelado; o comportamento do browser com `Link` dentro de um card arrastável não foi
   exercido.
5. Foco visível no selo de ciclo pelo teclado (o `Badge` com `asChild` não ganhou classe de foco própria;
   conferir se o anel padrão aparece).
6. Falha em `GET /boards/<id>/cycles`: o board carrega sem erro e sem selo de pendente. `useListBoardCycles`
   devolve `[]`, mas o caminho de erro não tem teste.
7. Aviso do diálogo no menu "⋯" do celular e no "Rodar de novo" do detalhe do card.
8. Ícone no detalhe do rascunho e na tabela de progresso do ciclo (só leitura de código; sem teste de
   componente para essas duas telas).
9. Papel `viewer`: vê ícones e selos, segue o link, não dispara.

## Lacunas de teste conhecidas

- `SpecDraftDetail` e `CycleProgressTable` não têm teste de ícone.
- `BoardClient` (montagem de `cycleLinkOf` a partir do hook) não tem teste; a cobertura vem das funções puras.
- Nenhum teste cobre a leitura de ciclos com erro.
