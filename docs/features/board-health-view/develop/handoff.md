# Handoff: Cards sem movimento na página Números

A página Números ganhou a seção "Cards sem movimento", entre o resumo do período e as entregas. Nada de API, SDK, índice, env ou `error.code`. `apiErrors` não mudou.

## Blueprint e arquivos

`B` abaixo é `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards`.

| Item do plano | Arquivos |
|---------------|----------|
| 10.1 Contrato | `packages/kanban-contract/src/stalledCards.ts` (novo), `src/index.ts`, `__tests__/stalledCards.test.ts` |
| 10.3 Agrupamento | `B/(components)/stalledCardGroups.ts`, `apps/app/__tests__/stalledCardGroups.test.ts`, `apps/app/__tests__/stalledCardFixtures.ts` |
| 10.3 URL | `B/(components)/withSearchParam.ts`, `apps/app/__tests__/withSearchParam.test.ts` |
| 10.4 Seção | `B/(components)/StalledCards.tsx`, `apps/app/__tests__/stalledCards.test.tsx` |
| 10.5 Edições | `B/(hooks)/useListBoardCards.tsx` (devolve `isPending`), `B/(pages)/[id]/metrics/BoardMetricsClient.tsx`, `apps/app/__tests__/boardMetricsClient.test.tsx` |
| 10.6 i18n | `metrics.stalled` em `packages/internationalization/translations/apps/app/pages/common/boards.ts` |
| 10.7 Documentação | `docs/board/SCREENS.md` |

Contrato novo: `stalledCards`, `isStalledDays`, `STALLED_DAYS`, `DEFAULT_STALLED_DAYS`, `StalledDays`, `StalledCard`, `StalledCardInput`. Só o app consome.

## Desvios do plano

- A linha de resumo é um `<output>` no lugar de `<p role="status">`. O papel é o mesmo, a regra `useSemanticElements` do Biome recusa o `p`, e o repositório já usa `<output>` em `BoardDispatchPauseBanner.tsx`.
- `LINK_CLASS` passou a ser exportada de `FlowDeliveries.tsx`, para a seção não repetir a string.

## Tela

`Números`: carregando (texto e três esqueletos), vazio (uma linha), erro (`LoadErrorState` dentro da seção) e cheio (grupos com `h3` e lista). Reaproveita `ToggleGroup` com as classes do seletor de período, `Skeleton`, `LoadErrorState`, `useNow` e `stageColumnName`. Sem cor, fonte, token ou movimento novo. Das skills de design saíram só essas escolhas; ninguém olhou a tela renderizada.

## Validação

| Comando | Resultado |
|---------|-----------|
| `pnpm --filter app typecheck`, `--filter @repo/kanban-contract typecheck` | passam |
| `pnpm --filter @repo/internationalization typecheck` | passa |
| `pnpm check` | 1738 arquivos, sem erro |
| `pnpm --filter app test` | 246 arquivos, 2193 testes. Rodou antes dos ajustes de lint e tipo (cabeçalhos `biome-ignore-all`, a fixture `PENDING_ASK` e o `<output>`) |
| `pnpm --filter app exec vitest run stalled withSearchParam boardMetricsClient flowDeliveries` | 5 arquivos, 25 testes, depois dos ajustes |
| `pnpm --filter @repo/kanban-contract test` | 46 arquivos, 974 testes, antes dos cabeçalhos de lint |
| `pnpm --filter @repo/kanban-contract exec vitest run stalled` | 9 testes, depois |

Sem smoke: não subi app nem emulador.

## A verificar no `/test`

Os fluxos F1 a F9 da seção 8 do plano continuam abertos no navegador. Os testes cobrem, com mocks, o agrupamento, os textos, o seletor e a escrita da URL, mas não isto:

- F3: trocar o limite sem requisição de rede. O teste só mostra `history.replaceState` chamado e `router.replace` não chamado. Repro: aba de rede aberta, clicar em 1, 7 e 14.
- F3 e F4: `useSearchParams` acompanhar o `replaceState` no Next de verdade. No teste ele é mock. Repro: clicar em "7 dias" e conferir se o botão fica marcado e a lista muda.
- F6: Voltar do card devolve `?period=` e `?stalled=`.
- F8: erro 500 em `/boards/[id]/cards` mostra a mensagem só na seção, e a rede lenta não passa pelo vazio.
- F9: light, dark, 390 px e 360 px, título longo, Tab e setas no seletor. O link do título tem a altura do texto (cerca de 20 px pelas classes, não medido); o alvo de 40 px do plano vale para o seletor.
- F2 com dado real: `updatedAt` recente não tira o card da lista (coberto só no teste do contrato).

## Pendências e lacunas

- Nenhuma pendência de infraestrutura e nenhum bloqueio.
- Sem teste de `useListBoardCards` devolvendo `isPending` com a sessão ainda pendente; `stalledCards.test.tsx` mocka o hook.
