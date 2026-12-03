# Handoff do /develop: registro de quem fez o quê no board

Branch `feat/board-activity-log`. Nada foi commitado nem criado como branch; as mudanças estão no working tree.

## Blueprint → arquivos

**1. Contrato (`packages/kanban-contract`)**
- `src/cardEvent.ts`: tipo de evento `action`, `CARD_ACTIONS`, `CardAction`, `cardActionFromTrigger`.
- `src/boardActivity.ts` (novo, exportado em `src/index.ts`): `BOARD_ACTIVITY_RETENTION_DAYS`, `BOARD_ACTIVITY_KINDS`, `BoardActivityDetail`, `boardActivityDetailSchema` (todos os objetos `.strict()`), `diffStageSettings`, `diffFlowOverrides`, `boardActivityExpiresAt`.
- `src/flowSettings.ts`: `flowOverridesOf`.
- Testes: `__tests__/boardActivity.test.ts` (novo), `__tests__/cardEvent.test.ts` (estendido).

**2. SDK (`packages/sdk`)**
- `src/types/board/cardEvent.ts`: membro `action` na união `CardEventDTO`.
- `src/types/board/activity.ts` (novo) e reexport em `types/board/index.ts`.
- `src/actions/boardActivity/action.ts` (novo) e registro `boardActivity` em `src/client/index.ts`.

**3. API (`apps/api`)**
- Mapper e repositório de evento: `(shared)/mappers/card-event.mapper.ts` (`action`, `expiresAt`, `asAction`), `(shared)/repositories/card-event.repository.ts` (`appendPersonAction`, transação com `updatedAt` do card e revisão do board).
- `(shared)/mappers/board-activity.mapper.ts`, `(shared)/repositories/board-activity.repository.ts`, `(shared)/lib/activity-log.ts` (novos).
- Rotas com gravação: `move`, `runs`, `stop`, `spec/approve` (dois ramos), `spec/discard`, `stage-settings`, `flow-settings`, `discovery-settings`, `reload`, `members` (POST), `members/[memberId]` (PATCH e DELETE), `credentials/scheduled-tasks/[stageKey]` (PUT e DELETE).
- Rota nova `app/(routes)/boards/[id]/activity/route.ts` (`requireBoardApi("manageMembers")`).
- `firestore.indexes.json`: índice `boardActivity (boardId ASC, createdAt DESC)` e TTL em `boardActivity.expiresAt` e `cardEvent.expiresAt`.
- `packages/shared/utils/helpers/log.ts`: escopo `"activity-log"` no `LogScope` (o tipo é fechado, sem isso `logEvent("activity-log", …)` não compila).

**4. App (`apps/app`)**
- `queryKeys.boards.activity`, `paths.ts` (`boards.activity`), `panelTitles.ts`.
- `boards/(pages)/[id]/activity/{page,BoardActivityClient,loading}`; `boards/(hooks)/useListBoardActivity.tsx`; `boards/(components)/{BoardActivityItem.tsx,boardActivityText.ts,activityLinkFor.ts}`.
- `BoardSectionNav.tsx`: aba `activity` opcional; seção sem link não aparece.
- Os sete chamadores da nav passam `activity: activityLinkFor(board, …)` (`BoardClient`, `BoardCyclesClient`, `BoardDiscoveriesClient`, `DiscoveryDetailClient`, `BoardMembersClient`, `BoardSettingsClient`, `BoardCredentialsClient`). `BoardMembersClient` usa `canManage` direto.
- `CardEventItem.tsx`: ponto de pessoa, frase por ação e corpo `null` para `action`.

**5. i18n**: `routes/index.ts` (`platform.boards.activity`), `boards.ts` (`nav.activity`, `cardDetail.timeline.types.action`, `timeline.actions.*`, bloco `activity`). Acrescentei a chave `activity.listLabel` (rótulo acessível da lista), que não estava na árvore do plano.

**6. Docs**: `docs/PRE-PRODUCTION.md` (seção 10: índice e duas políticas de TTL, com o efeito de cada falta), `docs/board/ACCESS.md`, `docs/board/SCREENS.md`.

## Contrato e raio de impacto

- `CardEventDTO` ganhou um membro: quem faz `switch` em `event.type` sem `default` quebra na compilação. No app, os dois pontos previstos (`CardEventItem`) estão cobertos; o typecheck do app passa.
- `BoardSectionNav.links` mudou de tipo (`activity` opcional). Consumidores: os sete clientes acima. Os testes que montam a nav (`boardSettingsClient`, `boardMembersChangeRole`) mockam a nav e não mudaram.
- `Client` do SDK ganhou `boardActivity`.

## Códigos de erro novos

Nenhum. `PAGINATION_CURSOR_INVALID`, `PAGINATION_INDEX_MISSING`, `BOARD_ROLE_INSUFFICIENT`, `BOARD_REPOSITORY_ACCESS_LOST`, `BOARD_NOT_FOUND` e `VALIDATION_FAILED` já têm entrada em `apiErrors`. `pnpm --filter api test apiErrorCodes` passou (2 testes).

## Desvios do plano

- `boardActivityDetailSchema` é um `discriminatedUnion` convertido com `as unknown as z.ZodType<BoardActivityDetail>`: o tipo inferido pelo Zod não casa com `StageField[]` do diff de recarga (o schema aceita `string[]` em `fields`).
- `member_remove.status` usa o tipo `BoardActivityMemberStatus` (`"pending" | "active"`) declarado no contrato, como o plano pedia, sob outro nome.
- `appendPersonAction` calcula `expiresAt` com o mesmo `at` do `createdAt`, dentro do método. Por isso `recordCardAction` não recebe `now` nem passa `expiresAt`.
- Em vez de repetir `canManageMembers(...) ? url : undefined` nos clientes, criei `activityLinkFor(board, href)`. Quatro dos clientes passaram do teto de complexidade cognitiva do Biome (15) com a expressão inline.
- O teste `boardSettingsActivity.test.ts` não foi criado. As asserções de `stage-settings`, `discovery-settings` e `reload` entraram nos arquivos de teste que já cobrem cada rota (`cardRunsRoutes`, `discoveryRoute`, `boardsRoutes`). O cenário é o mesmo; só mudou o arquivo.
- Nove arquivos de teste de rota existentes ganharam `vi.mock("@/(shared)/lib/activity-log")`. Sem o mock, a importação real puxa o repositório e o Firebase Admin e o teste cai antes de rodar. Fixture de `boardWith` em `cardRunsRoutes.test.ts` ganhou `stageSettings: {}`.

## Decisões tomadas sem você

| Decisão | Regra |
|---------|-------|
| Escopo `"activity-log"` adicionado ao `LogScope` compartilhado | repo_pattern (o tipo declara que todo call site novo precisa declarar o escopo) |
| `activityLinkFor` como helper em `(components)` | least_impact (evita estourar o limite de complexidade nos clientes) |
| `listLabel` no bloco `activity` do dicionário, para o `aria-label` da lista | spec / regra de ouro 2 (nenhum `aria-label` solto em JSX) |

## Pendências e bloqueios

Nenhum bloqueio. O plano dizia que a linha de descarte na Atividade era uma decisão visível para o board revisar: continua assim.

## Validação (instrumento de cada afirmação)

| O que | Comando | Resultado |
|-------|---------|-----------|
| Typecheck contrato, SDK, API, app, i18n | `pnpm --filter <ws> typecheck` | sem erro nos cinco |
| Lint e formato | `pnpm fix` e `pnpm check` | `Checked 1194 files … No fixes applied`, sem erros |
| Testes do contrato | `pnpm --filter @repo/kanban-contract test` | 26 arquivos, 419 testes |
| Testes da API | `pnpm --filter api test` | 136 arquivos, 1782 testes |
| Testes do app | `pnpm --filter app test` | 132 arquivos, 1150 testes |
| Testes do `@repo/shared` e do SDK | `pnpm --filter @repo/shared test`, `pnpm --filter @repo/sdk test` | 51 e 16 testes |
| Cobertura de `apiErrors` | `pnpm --filter api test apiErrorCodes` | 2 testes passando |
| Rota `GET /boards/:id/activity` | `apps/api/__tests__/boardActivityRoute.test.ts` | `owner` e `maintainer` 200; `operator` e `viewer` 403 `BOARD_ROLE_INSUFFICIENT`; cursor malformado e âncora ausente 400; índice ausente 503; `limit=abc` 400 (guard e repositório mockados) |
| Segredo fora do registro | `boardCredentialsRoutes.test.ts` e `boardActivityMapper.test.ts` | a chamada de gravação recebe só `{ kind, stageKey }`, sem a URL nem o token; `detail` com campo extra é lido como `null` |
| Falha de gravação não derruba a ação | `activityLog.test.ts` | a função resolve e `logEvent` recebe só `reason: <nome do erro>` |
| Índice e TTL declarados | `firestoreIndexes.test.ts` | 3 asserções novas passando |

Os testes de rota rodam com guard e repositórios mockados ou com os fakes do repo. Nenhum rodou contra o emulador do Firestore.

## A verificar no `/test`

Nada abaixo foi medido; não subi app nem emulador.

1. **Sinal de pronto de ponta a ponta.** Como dono, mover um card de Tarefas para Concluído e mudar o WIP de uma etapa. Esperado: "<login> moveu para Concluído" no grupo Concluído da timeline e a linha de WIP no topo da Atividade, com o nome da coluna. Instrumento: `agent-browser` e, na API, `GET /boards/:id/activity` com sessão.
2. **Gravação real no Firestore.** `appendPersonAction` e `append` nunca rodaram contra um banco. Conferir no emulador que o documento tem `expiresAt` = `createdAt` + 180 dias e que o `updatedAt` do card avança junto com o evento (consulta direta ao emulador).
3. **Outra aba vê o evento sem recarregar.** Duas sessões no mesmo card; ação numa, timeline da outra atualiza pelo `updatedAt` do card. Não medi a releitura.
4. **Paginação.** Gerar mais de 20 linhas (alternar a busca na web) e conferir "Carregar mais" sem repetir linha e com duas linhas no mesmo milissegundo. Só o hook foi testado, com a API mockada. O prefetch com `prefetchInfiniteQuery` no RSC não tem precedente no app e não foi exercitado: conferir que a primeira página chega hidratada e que o `loadError` aparece quando o servidor recebe 403.
5. **Papel.** Como `operator` e `viewer`: aba ausente e URL direta mostra o erro traduzido de `BOARD_ROLE_INSUFFICIENT`. O teste cobre a aba (`boardSectionNav.test.tsx`) e a rota, não a tela de erro.
6. **Recarga com mudança de arquivo** só se o fixture permitir mudar o `board.yml`; o teste de rota cobre `updated`, `unchanged`, `missing` e `invalid` com o cliente GitHub falso.
7. **Aprovar e descartar spec com GitHub real/falso**: evento "aprovou a spec" no grupo Tarefas; descarte na Atividade com o título.
8. **Visual**: Atividade e eventos `action` em light, dark e 390 px; aba nova alcançável na rolagem da nav; linhas quebram sem rolagem horizontal; o corpo `null` do evento `action` não deixa espaço vazio na timeline (conferido só por leitura do JSX, que não renderiza elemento). Sem screenshot e sem medida de contraste.
9. **TTL real**: o emulador não aplica TTL; só o `expiresAt` gravado é verificável.

## Lacunas de teste conhecidas

- Nenhum teste exercita `appendPersonAction` nem `BoardActivityRepository.append`/`listByBoard` (a consulta com índice composto). Teste com emulador cobriria, mas o plano decidiu não usar.
- Rota `runs`: o teste novo cobre `drag` → `trigger` e a recusa. `rerun` e `approve_stage` na rota e a ausência de evento para `cycle`/`retry` estão só no teste de `cardActionFromTrigger`.
- `BoardActivityClient` (a página inteira) não tem teste de componente; o item, o texto, o hook e a nav têm.
