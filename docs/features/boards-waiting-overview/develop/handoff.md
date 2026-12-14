# Handoff do develop: Meus boards mostra o que espera você

Implementação do plano sem desvios. Nada foi commitado.

## Blueprint para arquivos

**SDK**
- `packages/sdk/src/types/board/member.ts`: `BoardWaitingDTO`.
- `packages/sdk/src/actions/board/action.ts`: `board.listWaiting()`. O recurso `board` já estava no `Client`.

**API**
- `apps/api/(shared)/repositories/card.repository.ts`: `countWaiting(boardId, pullRequestStageKey)` com três `count()` só de igualdade, e o tipo `BoardWaitingCounts`.
- `apps/api/(shared)/lib/board-waiting.ts` (novo): `listWaitingOf(profile)`. Sem `profile.github` devolve `[]`. Fica só com membros ativos de `effectiveRole !== null`, lê os boards por `listByIds` e conta com concorrência 5.
- `apps/api/app/(routes)/boards/waiting/route.ts` (novo): `GET` sob `requireSessionApi`.
- `apps/api/__tests__/fakeFirestore.ts`: a query ganhou `count()`, que registra `<coleção>?count` em `reads`.

**App**
- `shared/lib/queryKeys.ts`: `queryKeys.boards.waiting()`, dentro de `boards.all`.
- `boards/(hooks)/useListBoardsWaiting.tsx` (novo): `fetchBoardsWaiting` e `useListBoardsWaiting`, com `staleTime: 0` e `refetchOnWindowFocus: true`, sem `refetchInterval`.
- `boards/(components)/BoardWaitingCounts.tsx` (novo): até três selos (`warning` com ponto, `destructive`, `neutral` com `GitPullRequestIcon`). O texto curto fica em `span aria-hidden` e o completo, singular ou plural, em `span.sr-only`. Esqueleto no carregamento. Retorna `null` quando não há nada a mostrar.
- `BoardCard.tsx`: props `waiting` e `waitingLoading`; a coluna da PR vem de `findPullRequestStage(board.config)?.column`.
- `(pages)/(home)/BoardsListClient.tsx`: usa o hook, monta um `Map` por `boardId` e passa `waitingLoading` só quando `access.effectiveRole !== null`.
- Design: nenhuma tela nova. Estados cobertos: carregando (esqueleto só na primeira leitura), vazio (nada renderizado), erro (cartão como antes, sem mensagem) e cheio. Reaproveitei `Badge` e `Skeleton` do design system; nenhum motion novo.

**i18n**
- `packages/internationalization/.../pages/common/boards.ts`: bloco `list.waiting` com singular e plural.
- Nenhum `error.code` novo, então `apiErrors` não mudou.

**Docs**
- `docs/board/SCREENS.md`: `boards-waiting-overview` na linha de Meus boards.

## Contrato e raio de impacto

Tipo e método novos, nada alterado. Consumidor único: `useListBoardsWaiting`. `GET /boards/waiting` não colide com `[id]`, e o `boardsRoutes.test.ts` passou.

## Desvios

Nenhum.

## Decisões em aberto e pendências

Nenhuma. Riscos R1 a R5 do plano seguem valendo; R2 (índice em produção) só se confirma lá.

## Validação

- `pnpm check`: sem erros.
- `pnpm --filter api typecheck`, `app`, `@repo/sdk` e `@repo/internationalization`: sem erros.
- `pnpm --filter api test`: 180 arquivos, 2453 testes passando. `pnpm --filter api test apiErrorCodes`: 2 passando.
- `pnpm --filter app test`: a primeira rodada falhou em um caso novo de `boardWaitingCounts` (singular da coluna da PR saía sem o nome da coluna). Corrigi em `BoardWaitingCounts.tsx` e rodei de novo só os três arquivos tocados (`boardWaitingCounts`, `boardsList`, `useListBoardsWaiting`): 11 testes passando. Não repeti a suíte inteira do app depois do ajuste; na primeira rodada era a única falha entre 1876 testes.
- Medido nos testes da API (`boardWaiting.test.ts`): três leituras `card?count` por board com etapa de PR e duas sem; `waiting_input` e `failed` na etapa da PR contam só no próprio balde; `idle` na PR conta em Aguardando PR; `running` e `queued` não contam; card apagado não conta; `githubRole` `none` ou `null` fica de fora; perfil sem GitHub devolve `[]` com zero leituras.
- Medido em `boardWaitingRoute.test.ts`: sem sessão responde 401; com sessão responde 200 com `{ data }` de `listWaitingOf`.
- Medido em `useListBoardsWaiting.test.tsx`: opções do observer com `staleTime` 0, `refetchOnWindowFocus` true e sem `refetchInterval`.
- Não rodei smoke local, e a validação visual não foi feita.

## A verificar no /test

- F1 a F10 da seção 8 do plano, em browser: selos no cartão, sumiço ao voltar para a aba, PR sem duplicar, acesso perdido sem selos, clique no selo abrindo `/boards/<id>`.
- Nome acessível do link contendo "1 card esperando resposta" e "2 cards com falha": o teste de componente só prova o `sr-only`, não o nome acessível calculado do link.
- Contraste em light e dark e quebra de linha a 390 px.
- Que a aba parada não refaça `GET /boards/waiting` (olhar a aba de rede).
- Consulta sem índice composto em produção: o emulador não cobra índice.

## Lacunas de teste conhecidas

- Sem teste de emulador, por decisão do plano.
- `useListBoardsWaiting` não tem teste do disparo real de foco; só as opções registradas.
