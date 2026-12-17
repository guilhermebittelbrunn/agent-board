# Handoff do develop: aceitar a recomendação pela notificação

Branch `feat/ask-reply-from-notification`. Nada foi commitado; as mudanças estão no working tree.

## Blueprint → arquivos

| Item do plano | Arquivos |
|---|---|
| Regra no contrato | `packages/kanban-contract/src/notificationReply.ts` (novo), `src/index.ts` (export), `__tests__/notificationReply.test.ts` |
| SDK | `packages/sdk/src/types/notification/pushReply.ts` (novo, reexportado em `notification/index.ts`), `src/actions/pushReply/action.ts` (novo), `src/client/index.ts` (campo `pushReply`) |
| Helper de resposta | `apps/api/(shared)/lib/answer-card-questions.ts` (novo; `answerCardQuestions` e `ANSWER_REFUSAL_STATUS`), `app/(routes)/boards/[id]/cards/[slug]/answers/route.ts` (passa a usar o helper) |
| Token | `(shared)/lib/push-reply/push-reply-token-format.ts`, `push-reply-token.ts`, `(shared)/mappers/push-reply-token.mapper.ts`, `(shared)/repositories/push-reply-token.repository.ts` (`issue`, `consume`) |
| Rota | `(shared)/validation/push-reply.schema.ts`, `app/(routes)/push-replies/route.ts` |
| Push com botão | `(shared)/lib/board-notifications.ts` (`reply` no draft, `replyOfferFor`, filtro por papel), `(shared)/lib/push-notifications.ts` (`withReply`, `PushReplyOffer`) |
| App | `apps/app/app/api/push-replies/route.ts` (novo), `apps/app/public/sw.js` |
| i18n | `translations/apps/app/shared/notifications.ts` (bloco `reply`), `translations/packages/shared/utils.ts` (4 códigos em `apiErrors`) |
| TTL | `firestore.indexes.json` (`pushReplyToken.expiresAt`) |
| Pré-produção | `docs/PRE-PRODUCTION.md` (seção nova depois do push no celular) |
| Testes | `apps/api/__tests__/`: `pushReplyToken`, `pushReplyTokenRepository`, `pushRepliesRoute`, `answerCardQuestions`, `pushReplyToken.emulator` (novos); `pushNotifications`, `boardNotifications`, `boardNotificationsReadBudget` (estendidos). `apps/app/__tests__/`: `serviceWorker` (estendido), `pushRepliesRoute` (novo) |

## Contrato e raio de impacto

- `@repo/kanban-contract`: exports novos `ACCEPT_RECOMMENDATION_ACTION`, `PUSH_REPLY_TTL_MS`, `canReplyFromNotification`,
  `recommendedReplyOf`, `RecommendedReply`. Aditivo. `ACCEPT_RECOMMENDATION_ACTION` não é importado por ninguém: o
  `sw.js` repete a string, porque é JavaScript puro servido como arquivo estático.
- `@repo/sdk`: `Client.pushReply.accept({ token })`, `AcceptPushReplyRequest`, `PushReplyDTO`. Consumidor: o route
  handler do app.
- `answers/route.ts` perde o `REFUSAL_STATUS` e o `try/catch` do redisparo, que passam para o helper. Outros
  consumidores de `cardEventRepository.answer` ou `resumeAfterAnswer`: nenhum além das duas rotas.
- `pushNotifications` aceita `reply` opcional por aviso. Sem `reply` o payload é o de hoje.

## Códigos de erro novos

`PUSH_REPLY_TOKEN_INVALID` (401), `PUSH_REPLY_TOKEN_EXPIRED` (401), `PUSH_REPLY_TOKEN_USED` (409) na API;
`PUSH_REPLY_UNAVAILABLE` (503 sem `NEXT_PUBLIC_API_URL`, 502 sem resposta da API) no route handler do app. Os quatro
estão em `apiErrors`, e `apiErrorCodesTranslated.test.ts` passa.

## Desvios do plano

- `ACCEPT_RECOMMENDATION_ACTION` existe no contrato (como o plano manda), mas o `sw.js` usa a constante local, sem
  import.
- A rota usa `withFirestoreQuota(async (req: Request) => …)` em vez de `NextRequest`, porque `parseRequestJson` pede
  `Request`.
- O route handler do app detecta o erro do axios por forma (`response.status`, `response.data.error.code`) em vez de
  `axios.isAxiosError`: o `apps/app` não declara `axios` como dependência.
- `replyOfferFor` ganhou um `.catch` próprio no `notifyStageResult`, em vez de depender só do `quietly`. Motivo: uma
  falha na leitura do evento não derruba o aviso inteiro; o push sai sem botão (o plano pede isso no critério de
  aceite "Degradação").
- O mapper `toPersistence` converte `expiresAt`/`usedAt`/`createdAt`/`updatedAt` de ISO para `Date`, para o documento
  guardar `Timestamp` e a política de TTL alcançar o campo.

## Decisões tomadas sem você

Todas as do plano (D1 a D12) foram seguidas. Nenhuma decisão nova de produto nesta etapa. Decisões técnicas menores:

- `repo_pattern`: o comentário no `sw.js` explica só o limite do Firefox para `openWindow`.
- `least_impact`: o teste de emulador usa 8 cliques simultâneos; é um número arbitrário, sem relação com regra.

## Pendências e bloqueios

- Teste de emulador escrito e não rodado: o JDK local é o 17 e o emulador exige o 21.
- Publicar o TTL e confirmar `NEXT_PUBLIC_API_URL` no app: já listado em `docs/PRE-PRODUCTION.md`.

## Validação (comandos e resultado)

| Comando | Resultado |
|---|---|
| `pnpm --filter api typecheck` | sem erros |
| `pnpm --filter app typecheck` | sem erros |
| `pnpm --filter @repo/kanban-contract typecheck`, `@repo/sdk`, `@repo/internationalization` | sem erros |
| `pnpm check` | sem diagnósticos (1566 arquivos) |
| `vitest run` em `apps/api` (`NODE_ENV=test`, sem emulador) | 182 arquivos, 2491 testes passando |
| `vitest run` em `apps/app` | 213 arquivos passando (a contagem de testes não foi lida) |
| `vitest run` em `packages/kanban-contract` | 40 arquivos, 801 testes passando |
| `pnpm --filter api test apiErrorCodes` | 1 arquivo, 2 testes passando |

## A verificar no `/test`

Nada abaixo foi medido: o `sw.js` só rodou dentro do `vm` dos testes, nunca num navegador, e nenhum push real saiu.

1. Botão aparece e responde em Chrome desktop contra o emulador: ativar push, fazer o agente chamar `ask` com uma
   pergunta e `recommended`, `complete_stage` com `needs_input`, clicar "Aceitar recomendação". Conferir a notificação
   "Resposta enviada", a resposta no card com o login da pessoa e o card de volta à fila ou rodando.
2. O corpo do push com a pergunta e o rótulo recomendado, em Chrome desktop (o `vm` só prova o objeto passado a
   `showNotification`).
3. Dois cliques com o mesmo token: `POST /api/push-replies` duas vezes; a segunda devolve `PUSH_REPLY_TOKEN_USED` e o
   card tem uma execução só. Não gravar o token no relatório.
4. Resposta pela tela e depois o botão: `CARD_QUESTIONS_NOT_PENDING`, o card abre.
5. Sem botão: duas perguntas, uma sem `recommended`, e `viewer` no board recebem a notificação de hoje.
6. Disputa real do token: `pnpm --filter api test:emulator` com JDK 21, arquivo `pushReplyToken.emulator.test.ts`.
7. Documento `pushReplyToken/<id>` no emulador: `expiresAt` e `usedAt` como `Timestamp`, `secretHash` com 64 hex,
   nenhum campo com o segredo.
8. Celular real, Firefox e a política de TTL publicada: ficam para depois do deploy (`docs/PRE-PRODUCTION.md`).

## Lacunas de teste conhecidas

- Nenhum teste liga o `emitBoardNotifications` real ao `pushNotifications` real: cada um é coberto com o outro
  mockado. A junção só aparece no fluxo do item 1.
- `ACCEPT_RECOMMENDATION_ACTION` no contrato e a string do `sw.js` podem divergir sem teste que acuse.
