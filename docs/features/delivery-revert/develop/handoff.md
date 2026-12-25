# Handoff do develop: reverter uma entrega direto do card concluído

Um card concluído pelo merge ganhou "Reverter entrega". O board abre a PR de revert, mostra o estado dela num
painel do card e faz o merge quando alguém pede. O card continua em Concluído.

Abaixo, `boards/` é `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/` e `lib/` é
`apps/api/(shared)/lib/`.

## Blueprint e arquivos

| Item | Arquivos |
|------|----------|
| Contrato do domínio | `packages/kanban-contract/src/deliveryRevert.ts` (novo), `index.ts`, `boardLanes.ts`, `backlogAudit.ts`, `flowMetrics.ts`, `deliveryNotes.ts` |
| SDK | `packages/sdk/src/types/board/card.ts`, `src/actions/boardCard/action.ts` |
| Cliente GitHub | `lib/github/github-client.ts`, `github-rest-client.ts`, `github-fake-client.ts`, `github-errors.ts` |
| Persistência | `apps/api/(shared)/mappers/card.mapper.ts`, `repositories/card.repository.ts` |
| Serviço | `lib/pull-request/delivery-revert.ts`, `delivery-revert-state.ts`, `pull-request-snapshot.ts` (novos), `pull-request-sync.ts`, `pull-request-actions.ts`, `pull-request-open.ts`, `pull-request-events.ts` |
| Rotas | `validation/delivery-revert.schema.ts`, `app/(routes)/boards/[id]/cards/[slug]/pull-request/revert/{,merge/,sync/}route.ts` |
| Webhook e script | `lib/pull-request/pull-request-webhook.ts`, `apps/api/scripts/github-webhook.mjs` (`--target revert`) |
| Card revertido fora do sync e do CI da base | `lib/card-sync.ts`, `lib/pull-request/pull-request-base-checks.ts` |
| Hooks e schema | `boards/(hooks)/useBoardCardCrud.tsx`, `(validations)/revertDeliveryFormSchema.ts` |
| Botão, diálogo e painel | `boards/(components)/RevertDeliveryButton.tsx`, `RevertDeliveryDialog.tsx`, `CardDeliveryRevert.tsx` (novos), `CardPullRequest.tsx`, `CardBaseChecksFailure.tsx`, `CardDetailClient.tsx` |
| Selo "Revertida" | `boards/(components)/BoardCardItem.tsx`, `BoardListView.tsx`, `FlowDeliveries.tsx` |
| i18n | `translations/apps/app/pages/common/boards.ts`, `translations/packages/shared/utils.ts` |
| Docs | `docs/board/{ARCHITECTURE,ACCESS,DECISIONS}.md`, `docs/PRE-PRODUCTION.md` |

## Contrato

- `CardDTO.deliveryRevert` traz o número da PR desfeita, quem pediu (só o `login`), quando, o motivo, a PR de
  revert e a última falha. `userId` e `nodeId` não saem da API.
- `apiClient.boardCard.revertDelivery` (`{ reason? }`), `mergeDeliveryRevert` e `syncDeliveryRevert`. Só o app
  consome.
- `FlowMetricsDoneCard.deliveryRevert` e `FlowMetricsDelivery.reverted` são obrigatórios, então quem monta esses
  tipos precisa do campo.
- `findByPullRequest` passou a devolver `{ card, target }`, com `target` dizendo se o número é da entrega ou do
  revert.

## Códigos de erro novos

`DELIVERY_NOT_REVERTIBLE`, `DELIVERY_ALREADY_REVERTED`, `DELIVERY_REVERT_IN_PROGRESS`,
`DELIVERY_REVERT_REJECTED` e `DELIVERY_REVERT_PERMISSION_MISSING`, todos em `apiErrors`. O teste
`apiErrorCodesTranslated` passa dentro de `pnpm --filter api test`.

## Desvios do plano

- `actionErrorCode` foi movido para `lib/github/github-errors.ts`, em vez de só exportado.
- O estado do revert ficou em `delivery-revert-state.ts`. Com tudo num arquivo, sync e webhook importavam a
  abertura da PR, que lê `@/env`, e os testes do script de webhook quebravam.
- `markReadyForReview` também passou a tratar `RATE_LIMITED` do GraphQL como limite de requisições.
- No GitHub falso, `findOpenPullRequest` devolve `null` para branch `revert-` que ele não criou.
- Um card concluído e mergeado agora mostra "Reverter entrega". A expectativa antiga em
  `cardPullRequest.test.tsx` mudou.
- O selo "Revertida" também aparece no cabeçalho do painel.

## Decisões tomadas fora do plano

| Decisão | Regra | Produto |
|---------|-------|---------|
| Pedir o merge de um revert já fechado ou mergeado responde `PULL_REQUEST_NOT_OPEN` | `repo_pattern` | não |
| O diálogo aberto continua montado se a oferta de revert deixa de valer | `least_impact` | não |
| Eventos de comentário na PR de revert são ignorados pelo webhook | `spec` | não |
| Serviço dividido em `delivery-revert.ts`, `delivery-revert-state.ts` e `pull-request-snapshot.ts` | `repo_pattern` | não |
| `actionErrorCode` mora junto dos outros mapeamentos de erro do GitHub | `least_impact` | não |

## Telas

- Painel do revert: estados pedindo, pedido parado, falha (com link da PR original), aberta, fechada e
  mergeada. Reaproveita `PullRequestDetails`, `PullRequestSync` e os tons de mergeability do painel da PR.
- Diálogo: lista os cards que declaram dependência, com carregando, erro e vazio; motivo opcional de até 300
  caracteres; confirmação destrutiva.

## Validação

| Comando | Resultado |
|---------|-----------|
| `pnpm turbo run lint typecheck test` | 27/27 tarefas (antes das edições em `docs/`) |
| `pnpm --filter api test` | 208 arquivos, 2783 testes |
| `pnpm --filter app test` | 244 arquivos, 2187 testes |
| `@repo/kanban-contract`, testes | 46 arquivos, 991 testes |
| typecheck de `api`, `app`, `kanban-contract` e `internationalization` | sem erros |
| `pnpm check` (depois das edições em `docs/`) | 1744 arquivos, sem erros |

Não rodei `test:emulator`, `build`, `pnpm e2e` nem smoke local. Nenhum processo foi iniciado.

## A verificar no `/test`

1. Input e payload de `revertPullRequest`. Não há schema do GraphQL do GitHub instalado no repo e a
   documentação não foi lida. O teste do cliente REST confere o que o código envia, não o que o GitHub aceita.
2. Com GitHub real: se Contents e Pull requests em escrita bastam; tipo de erro num revert com conflito; revert
   de PR que tocou `.github/workflows/`; nome da branch criada (a adoção de uma PR já aberta depende de
   `revert-<número>-<branch>`); pedir o revert de novo depois de fechar o primeiro; CI numa PR aberta pelo App.
3. `listOpenReverts` filtra por campo aninhado (`deliveryRevert.pullRequest.state`). Só rodou contra o
   repositório falso; falta Firestore real ou emulador.
4. Fluxos F1 a F8 da seção 8 do plano com o GitHub falso. As branches `feat/qa-pr-revert-conflict` e
   `feat/qa-pr-revert-denied` forçam as recusas.
5. Painel, diálogo e selos em claro e escuro, a 1440 px e 390 px.
6. Para onde o foco vai quando o diálogo fecha e o botão que o abriu some da tela.
7. O painel em "pedindo" não se atualiza sozinho com o passar do tempo, porque não há polling. Ver se "pedido
   parado" aparece ao recarregar depois de 2 minutos.
8. O GitHub falso guarda as PRs em memória. Reiniciar a API faz a sincronização de um revert antigo responder
   que a PR não existe.

## Lacunas de teste

- O selo "Revertida" em `BoardCardItem` e `BoardListView` não tem teste.
- Nenhum teste novo usa o emulador.

## Pendências

- Infra: conferir as permissões do GitHub App num repositório de teste (registrado em
  `docs/PRE-PRODUCTION.md`). Não há variável de ambiente nem índice novo.
- Fora do escopo: o board não acompanha o CI da base no merge do revert
  (`lib/pull-request/pull-request-base-checks.ts`).
