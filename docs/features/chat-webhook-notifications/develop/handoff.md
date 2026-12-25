# Handoff: avisos do board num webhook do Discord

Branch `feat/chat-webhook-notifications`. Nada commitado.

## Blueprint → arquivos

| Item do plano | Arquivos |
|---|---|
| 10.1 contrato do board | `packages/kanban-contract/src/chatWebhook.ts` (novo), `src/boardActivity.ts`, `src/index.ts`, `__tests__/chatWebhook.test.ts` (novo), `__tests__/boardActivity.test.ts` |
| 10.2 SDK | `packages/sdk/src/types/notification/{chatWebhook,describe}.ts` (novos) e `index.ts`, `types/board/chatWebhook.ts` (novo) e `index.ts`, `actions/boardChatWebhook/action.ts` (novo), `client/index.ts` |
| 10.3 mapper e repositórios | `apps/api/(shared)/mappers/chat-webhook.mapper.ts`, `(shared)/repositories/chat-webhook.repository.ts`, `chat-webhook-delivery.repository.ts`, `firestore.indexes.json` (TTL) |
| 10.3 envio | `(shared)/lib/chat-webhook/{discord-send,chat-message,chat-notices}.ts`, `(shared)/lib/board-notifications.ts` |
| 10.3 rotas | `(shared)/validation/chat-webhook.schema.ts`, `app/(routes)/boards/[id]/chat-webhook/route.ts` e `test/route.ts` |
| 10.4 app, dados | `shared/lib/queryKeys.ts`, `boards/(hooks)/{useFindBoardChatWebhook,useBoardChatWebhookCrud}.tsx`, `boards/(validations)/chatWebhookSchema.ts` |
| 10.4 app, tela | `boards/(components)/{BoardChatWebhookSection,BoardChatWebhookForm,RemoveChatWebhookDialog}.tsx`, `boardActivityText.ts`, `(pages)/[id]/settings/BoardSettingsClient.tsx` |
| 10.4 extração da cópia | `apps/app/shared/lib/notifications.ts`, `NotificationItem.tsx`, `useBrowserNotifications.ts`, `__tests__/notificationCopy.test.ts` |
| 10.5 i18n | `apps/app/pages/common/boards.ts`, `apps/app/shared/notifications.ts`, `packages/shared/utils.ts` |
| 10.6 docs | `docs/board/{ARCHITECTURE,SCREENS,ACCESS}.md`, `docs/{SECURITY,SETUP,PRE-PRODUCTION}.md`, `apps/api/.env.example` |

## Contrato

- SDK novo: `apiClient.boardChatWebhook.{find,save,remove,sendTest}`, `BoardChatWebhookDTO`, `SaveBoardChatWebhookRequest`, `ChatWebhookTestDTO`, `CHAT_WEBHOOK_EVENTS`.
- `describeNotification`, `notificationPath`, `notificationTextParam` e `isNotificationType` saíram do app para o SDK. Consumidores: o mapa de avisos do app e `chat-message.ts` da API.
- Atividade do board ganhou `chat_webhook_save` (`change`: `created`, `replaced`, `events`) e `chat_webhook_remove`.
- Nenhum DTO existente mudou.

## Códigos de erro novos

`CHAT_WEBHOOK_URL_INVALID` (422), `CHAT_WEBHOOK_URL_REQUIRED` (422), `CHAT_WEBHOOK_NOT_FOUND` (404) e `CHAT_WEBHOOK_ENCRYPTION_NOT_CONFIGURED` (503). Os quatro têm entrada em `apiErrors` (`pnpm --filter api test apiErrorCodes`: 2/2).

## Tela

Configuração, seção Discord. Estados cobertos: carregando, erro de leitura, sem webhook, configurado, último erro, sem chave (`boardChatWebhookSection.test.tsx`, exceto carregando e o texto do último erro fora do teste recusado). Reutiliza `SettingsSection`, `SettingsHelp`, `HookFormInputPassword`, `HookFormSwitch`, `Footer`, `Alert`, `Dialog`, `Spinner` e `LoadErrorState`. Nenhum token, fonte ou motion novo. O carregando é um spinner, como na Atividade, e não um skeleton. "Enviar teste" e "Remover webhook" ficam sob a linha de status, longe do "Salvar".

Das skills de design: `anti-ui-slop`, `emil-design-eng` e `frontend-design` foram carregadas; da `hallmark` li o trecho de Component scope e App screens em `references/flow.md`; da `ui-ux-pro-max` só busquei as regras de formulário e confirmação no `SKILL.md`.

## Desvios do plano

- `BoardSettingsClient.tsx` ganhou `settingsMenuItems` e a seção foi dividida em `SavedWebhookActions` e `WebhookSettings`: os dois componentes passavam do limite de complexidade do Biome.
- A rota `DELETE` usa o literal `204`, como as outras rotas (`HTTP_STATUS` não tem `NO_CONTENT`).
- `boardNotificationsReadBudget.test.ts` ganhou `chatWebhook/b1` nas três listas de leitura (previsto no plano) e `boardNotifications.test.ts` passou a mockar o canal. Nenhuma asserção foi removida.
- O teste de `chatNotices` mocka o repositório de envio, porque o `fakeFirestore.create` aceita id repetido.

## Validação

| Comando | Resultado |
|---|---|
| `pnpm turbo run lint typecheck test` | 27/27 tasks. api 212 arquivos e 2826 testes; app 244 e 2196; kanban-contract 46 e 986; sdk 3 e 16; internationalization 4 e 33 |
| `pnpm check` | 1757 arquivos, sem erro |
| `vitest run -c vitest.emulator.config.mts chatWebhookDelivery` (em `apps/api`) | 1/1, contra o emulador de Firestore que já estava na 8080 |

Não rodei `pnpm build`, o `test:emulator` inteiro (o emulador de Storage não estava de pé) nem `pnpm e2e`. Não houve smoke com a app no ar.

## Afirmações medidas

- As quatro rotas respondem 403 `BOARD_ROLE_INSUFFICIENT` a `maintainer`, `operator` e `viewer` (`chatWebhookRoutes.test.ts`).
- As respostas de `GET` e `PUT` não têm a URL nem `sealed`, e a do teste recusado não tem o token (mesmo arquivo).
- Aviso repetido não sai de novo, mesmo depois de um 404 (`chatNotices.test.ts`); dois `markSent` simultâneos dão um `created` e um `duplicate` (teste de emulador).
- O envio usa `redirect: "manual"` e `allowed_mentions: { parse: [] }`; 302, 404 e 429 viram falha com o status, e nada vai ao console quando o `fetch` lança (`discordSend.test.ts`).
- O pior caso de texto fica abaixo de 2000 caracteres nos 12 tipos (`chatMessage.test.ts`).

## A verificar no `/test`

- Claro, escuro e 390 px: estados da seção, grade dos 12 switches, `Alert` de erro.
- Foco: ao cancelar o diálogo ele deve voltar a "Remover webhook". Ao confirmar, esse botão sai da tela e suspeito que o foco caia no `body`; medir com `document.activeElement`.
- Aviso real de ponta a ponta com preload no `fetch` da API (seção 8 do plano): `needs_input`, `failed`, PR aberta, conflito, merge e reenvio do webhook do GitHub.
- Etapa e webhook do GitHub seguem respondendo com o Discord fora (404, 429, sem resposta em 5 s).
- `GET /boards/:id` sem nada do webhook e documento `chatWebhook/<boardId>` só com `sealed` em `v1.`.
- API com `CREDENTIALS_ENCRYPTION_KEY=invalida`: sobe e a seção aparece desligada.
- `pnpm build`.

## Lacunas de teste

- Os 5 s de limite não têm teste com relógio; o teste simula o `TimeoutError`.
- O spinner de carregamento e os textos de `timeout`, `network` e `secret_unreadable` na tela não têm teste.

## Pendências e bloqueios

Sem bloqueio. Fora do código (detalhe em `docs/PRE-PRODUCTION.md`): publicar o TTL de `chatWebhookDelivery.expiresAt`; `CREDENTIALS_ENCRYPTION_KEY` e `NEXT_PUBLIC_APP_URL` na API de produção; conferir com um webhook real o formato da URL, `?wait=true`, `allowed_mentions`, o escape e o limite de 2000, porque a documentação do Discord não foi lida.
