# Revisão: registro de quem fez o quê no board

Escopo: `git diff origin/main...HEAD` na branch `feat/board-activity-log` (77 arquivos, 9 commits do `/develop`), mais as três correções desta revisão, que ficam no working tree.

## Branch

- Nome: `feat/board-activity-log`, reutilizada. O board deu o nome (modo board); a revisão não renomeou nem criou branch.
- Base: `origin/main`, já mergeada antes da revisão, sem conflito.
- Regex do padrão de `.claude/rules/git-commits.md`: passou (`branch OK: feat/board-activity-log`). A forma sem `project` vale porque a feature toca vários apps.

## Revisão

### 🔴 Bloqueante

Nenhum.

### 🟡 Atenção

- `apps/api/(shared)/lib/activity-log.ts:54`: `recordBoardActivity` gravava o `detail` sem validar. O `.strict()` do `boardActivityDetailSchema` só rodava na leitura (`board-activity.mapper.ts:27`), e o JSDoc do schema (`packages/kanban-contract/src/boardActivity.ts:146`) dizia que uma gravação com campo a mais era recusada. Não era: um `detail` montado com spread (`{ kind: "credential_save", ...saved }`) passa pelo TypeScript, porque o compilador não aponta propriedade excedente que vem de spread, e o segredo iria parar no Firestore, onde só a leitura o esconderia (regra de ouro 15). **Corrigido**: a função valida com `boardActivityDetailSchema.safeParse` antes do `append`, grava `parsed.data` e, quando o detalhe não casa, registra `logEvent("activity-log", "board-activity-invalid", { kind })` e não grava. O JSDoc do schema passou a descrever o que acontece de fato.
- `apps/api/app/(routes)/boards/[id]/cards/[slug]/runs/route.ts:56`: o evento `action` (`trigger`, `rerun`, `approve_stage`) é gravado depois de `triggerStage`, que já chamou `pumpBoard` e pode ter despachado a etapa. Se o despacho gera evento na timeline, "disparou a etapa" aparece depois dele. Não muda o que foi gravado, só a ordem na tela. Fica para o `/test` medir.

### 🟢 Sugestão / nit

- `apps/app/.../boards/(hooks)/useListBoardActivity.tsx:9`: `fetchBoardActivity` não seguia o par `useListX` + `fetchXList` da regra de ouro 8 (o par de notificações é `fetchNotificationsList`). **Corrigido**: renomeado para `fetchBoardActivityList`. Ninguém fora do arquivo importava a função.
- `apps/api/(shared)/lib/activity-log.ts:19-22`: havia um JSDoc solto, sem símbolo abaixo, logo antes do JSDoc de `recordCardAction`. **Corrigido**: virou comentário de linha. O conteúdo (por que as duas funções engolem a falha) continua.
- `apps/api/app/(routes)/boards/[id]/cards/[slug]/spec/discard/route.ts:41`: `recordCardAction` grava um evento num card já marcado com `deletedAt` e mexe de novo no `updatedAt` dele e na revisão do board. Inofensivo, e a timeline de um card descartado não é lida. O plano escolheu assim; fica registrado.
- Cada ação de card agora faz uma segunda transação (`appendPersonAction`) que avança a revisão do board. Os clientes que acompanham o board pela revisão relêem uma vez a mais por ação. Custo baixo; não precisa mudar.

### ✅ OK

- Autorização: `GET /boards/:id/activity` usa `requireBoardApi("manageMembers")`, que resolve o papel efetivo em `resolveBoardAccess` antes do handler. A aba só aparece para quem tem `canManageMembers` (`activityLinkFor.ts`), e a API recusa os demais.
- Segredo: a credencial grava só `{ kind, stageKey }` nas duas rotas de `credentials/scheduled-tasks/[stageKey]`. Com a correção acima, um campo a mais também não chega ao banco.
- Falha de gravação não derruba a ação: as duas funções de `activity-log.ts` têm `try/catch` e registram só o nome do erro. Todas as chamadas ficam depois do sucesso da ação principal (conferido em `move`, `runs`, `stop`, `spec/approve` nos dois ramos, `spec/discard`, `stage-settings`, `flow-settings`, `discovery-settings`, `reload`, `members` POST, `members/[memberId]` PATCH e DELETE, credenciais PUT e DELETE). `stage-settings`, `flow-settings`, `discovery-settings` e a troca de papel só gravam quando algo mudou; `reload` só grava no ramo `updated`.
- Retenção: `BOARD_ACTIVITY_RETENTION_DAYS = 180` no contrato; `boardActivityExpiresAt` é usado pelos dois repositórios; TTL declarado em `firestore.indexes.json` para `boardActivity.expiresAt` e `cardEvent.expiresAt`. Os eventos de card que não são ação levam `expiresAt: null`, que o TTL ignora.
- Paginação: `listByBoard` usa o `paginate` do `BaseRepository` (`createdAt desc` com o id desempatando), `parseListQuery` valida `limit` e `cursor` com Zod, e a rota responde `PAGINATION_CURSOR_INVALID` (400) e `PAGINATION_INDEX_MISSING` (503), os dois já presentes em `apiErrors`. O índice `boardActivity (boardId ASC, createdAt DESC)` segue o mesmo formato do índice de `notification`.
- Repositório e mapper: `BoardActivityRepository` estende `BaseRepository` com o mapper no `super`; o mapper normaliza `createdAt` com `normalizeFirestoreInstant`, lê o `detail` com `safeParse` e devolve `null` quando o registro não casa; `toPersistence` usa lista fechada de chaves. `expiresAt` não sai no DTO.
- Contrato: `CardAction`, `BoardActivityDetail` e o schema vivem em `@repo/kanban-contract`; o SDK só reexporta. `BoardActivityActions` segue o padrão do SDK, está registrado no `Client` e deixa o erro propagar cru.
- App: chamadas só por `apiClient.boardActivity` e, no RSC, por `getServerApiClient`; o prefetch usa a mesma `queryKeys.boards.activity(id)` do hook; `page.tsx` é Server Component e só os componentes com estado ou hook têm `"use client"`. Estados de carregamento (`loading.tsx` e `Container loading`), vazio (`Empty`), erro (`handleClientError(new FormattedError(...))`) e "Carregar mais" com `loading`/`disabled`.
- i18n: nenhuma string solta nos arquivos novos; `aria-label` da lista vem de `activity.listLabel`. Nenhum código de erro novo.
- Comentários: nenhuma referência a artefato do fluxo no código.
- Spec: o corte de MVP de `specs/features/board-activity-log.md` (timeline do card com as sete ações, página Atividade paginada para `maintainer` ou acima, credencial sem segredo, expiração) bate com o que foi implementado. Nenhuma divergência.

### 👁 Verificar no `/test`

1. **Gravação real e `expiresAt`** (handoff, itens 2 e 9). `appendPersonAction` e `append` nunca rodaram contra um banco. Repro: com o emulador, mover um card e mudar o WIP de uma etapa; consultar `cardEvent` e `boardActivity` e conferir `expiresAt - createdAt = 180 dias` e que o `updatedAt` do card avançou junto com o evento.
2. **Consulta com índice composto** (handoff, item 4). Repro: gerar mais de 20 registros (alternar a busca na web das descobertas) e paginar `GET /boards/:id/activity` até o fim, conferindo que nenhum id se repete e que o último `nextCursor` é `null`. No app, conferir que a primeira página chega hidratada do RSC e que "Carregar mais" acrescenta linhas sem duplicar.
3. **Ordem do evento de disparo na timeline** (achado 🟡 desta revisão). Repro: arrastar um card para uma etapa com runner disponível e ver se "<login> disparou a etapa" fica antes ou depois dos eventos que o despacho grava no mesmo grupo.
4. **Sinal de pronto de ponta a ponta** (handoff, item 1). Repro: como dono, mover um card para Concluído e mudar o WIP; esperado "<login> moveu para Concluído" no grupo Concluído e a linha de WIP no topo da Atividade, com o nome da coluna.
5. **Outra aba vê o evento sem recarregar** (handoff, item 3). Repro: duas sessões no mesmo card, ação numa, timeline da outra atualiza.
6. **Papel** (handoff, item 5). Repro: como `operator` e `viewer`, a aba não aparece e a URL direta mostra o texto traduzido de `BOARD_ROLE_INSUFFICIENT`. Conferir também que o prefetch do RSC com 403 não quebra a página.
7. **Aprovar e descartar spec** (handoff, item 7): "aprovou a spec" no grupo Tarefas; descarte na Atividade com o título.
8. **Visual** (handoff, item 8): Atividade e eventos `action` em light, dark e 390 px; aba nova alcançável na rolagem da nav; linhas quebram sem rolagem horizontal; o corpo `null` do evento `action` não deixa espaço vazio.
9. **Suíte depois das correções**: `apps/api/__tests__/activityLog.test.ts` compara `detail` por igualdade profunda; `parsed.data` é outro objeto com o mesmo conteúdo, então o teste deve seguir passando. Rodar `pnpm --filter api test activityLog` e a suíte do app (rename de `fetchBoardActivityList`).

## Correções aplicadas

| Arquivo | O que mudou |
|---------|-------------|
| `apps/api/(shared)/lib/activity-log.ts` | `recordBoardActivity` valida o `detail` com `boardActivityDetailSchema.safeParse` antes de gravar; detalhe inválido não é gravado e gera `logEvent("activity-log", "board-activity-invalid", { kind })`. O JSDoc solto virou comentário de linha. |
| `packages/kanban-contract/src/boardActivity.ts` | JSDoc do `boardActivityDetailSchema` descreve as duas proteções: o gravador descarta detalhe com campo a mais e a leitura devolve `null` para registro que deixou de casar. |
| `apps/app/.../boards/(hooks)/useListBoardActivity.tsx` | `fetchBoardActivity` renomeado para `fetchBoardActivityList`. |

Antes e depois da correção que muda comportamento:

```ts
// antes
await boardActivityRepository.append({ ..., detail, now });

// depois
const parsed = boardActivityDetailSchema.safeParse(detail);
if (!parsed.success) {
    logEvent("activity-log", "board-activity-invalid", { kind: detail.kind });
    return;
}
await boardActivityRepository.append({ ..., detail: parsed.data, now });
```

## Raio de impacto

- `CardEventDTO` (`packages/sdk/src/types/board/cardEvent.ts`) ganhou o membro `action`. Na API, os leitores filtram por tipo (`agent-card-view.ts` lê `answer` e `artifact`, `cycle-detail.ts` lê `update` e `report`), então o evento novo não entra no `get_card` dos agentes nem no detalhe do ciclo. No app, o único `switch` sobre `event.type` é o `CardEventItem.tsx`, já coberto. `apps/runner` não importa o tipo.
- `cardEventDocument` agora grava `action: null` e `expiresAt: null` em todo evento novo. Nenhuma consulta filtra por esses campos.
- `Client` do SDK ganhou `boardActivity`; só o app usa.
- `BoardSectionNav.links` aceita `activity` opcional; os sete clientes da nav passam o link.
- `LogScope` em `@repo/shared` ganhou `"activity-log"`; é um valor a mais na união, sem efeito nos usos atuais.

## Lacunas de teste

- `appendPersonAction`, `BoardActivityRepository.append` e `listByBoard` sem teste contra banco (do handoff): **continua aberta**. O item 1 e o item 2 de "Verificar no `/test`" medem isso.
- Rota `runs` com `rerun` e `approve_stage`, e ausência de evento para `cycle`/`retry` na rota (do handoff): **continua aberta**.
- `BoardActivityClient` sem teste de componente (do handoff): **continua aberta**.
- Nova: `recordBoardActivity` com `detail` fora do contrato (campo a mais) não chama `append` e registra `board-activity-invalid`. **Aberta**, nasceu da correção desta revisão; cabe em `apps/api/__tests__/activityLog.test.ts`.

## Decisões em aberto

Nenhuma.

## Gates

| Gate | Comando | Resultado |
|------|---------|-----------|
| Typecheck | `pnpm turbo run typecheck --filter=api --filter=app --filter=@repo/kanban-contract --filter=@repo/sdk` | 4 de 4 sem erro |
| Lint e formato | `pnpm check` | `Checked 1194 files in 2s. No fixes applied.` |
| Cobertura de `apiErrors` | `pnpm --filter api test apiErrorCodes` | 1 arquivo, 2 testes passando |

As suítes Vitest não rodaram nesta etapa.

## Plano de commits

1. `docs(kanban-contract): describe where the board activity schema is enforced`: `packages/kanban-contract/src/boardActivity.ts`
2. `fix(api): validate board activity detail before storing it`: `apps/api/(shared)/lib/activity-log.ts`
3. `refactor(app): rename board activity fetcher to the list convention`: `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useListBoardActivity.tsx`
4. `docs(features): board-activity-log review`: `docs/features/board-activity-log/review/review.md`, `docs/features/board-activity-log/STATE.md`

O primeiro commit saiu como `docs(kanban-contract)` em vez de `fix(kanban-contract)`, porque a mudança é só no texto do JSDoc.

## Commits realizados

- `cec0a725` docs(kanban-contract): describe where the board activity schema is enforced
- `6df1b333` fix(api): validate board activity detail before storing it
- `6b2e35df` refactor(app): rename board activity fetcher to the list convention
- `docs(features): board-activity-log review` com este arquivo e o `STATE.md`

Execução disparada pelo board: os commits foram enviados para `origin/feat/board-activity-log` no fim da etapa.
