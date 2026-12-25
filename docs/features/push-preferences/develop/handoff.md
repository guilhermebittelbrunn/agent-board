# Handoff: escolher o que chega no celular e em que horário

Implementado conforme o [plano](../analyze/plan.md), sem commit. A branch é `feat/push-preferences`.

## Blueprint e arquivos

| Plano | Arquivos |
|-------|----------|
| 10.1 contrato | `packages/kanban-contract/src/cycleSchedule.ts` (`clockTimeSchema`, `timeZoneSchema`) |
| 10.2 SDK | `packages/sdk/src/types/notification/{notification,push,index}.ts`, `user/user.ts`, `account/account.ts`; teste novo `packages/sdk/__tests__/notificationPreferences.test.ts` |
| 10.3 PR #113 | `packages/sdk/src/types/notification/describe.ts`, `apps/app/shared/lib/notifications.ts`, `NotificationItem.tsx`, `useBrowserNotifications.ts`, `apps/app/__tests__/notificationCopy.test.ts` (cópias de `origin/feat/chat-webhook-notifications`) |
| 10.4 API | `(shared)/lib/push-preferences.ts` (novo), `push-notifications.ts`, `board-notifications.ts`, `validation/account.schema.ts`, `app/(routes)/account/route.ts` |
| 10.5 app | `(validations)/accountFormSchema.ts`, `(components)/NotificationTypeSwitches.tsx` e `QuietHoursFields.tsx` (novos), `AccountNotificationsForm.tsx`, `AccountPushDevices.tsx` (âncora `push-devices`), `PushDeviceList.tsx` (exporta `fill`) |
| 10.6 i18n | `translations/apps/app/pages/common/account.ts` |
| 10.7 docs | `docs/ARCHITECTURE.md`, `docs/PRE-PRODUCTION.md` |

## Contrato

- `NotificationPreferences` ganhou `push` e `quietHours`. `NotificationPreferencesPatch` é o que se grava e se envia.
- `PUSH_NOTIFICATION_TYPES`, `PushNotificationType` e `NOTIFICATION_PREFERENCE_KEYS` saíram.
- `AccountDTO` e `UpdateAccountRequest` mudaram. Quem consome: `GET`/`PUT /account`, `withAvatarUrl` e a aba de
  notificações.
- Nenhum `error.code` novo, então `apiErrors` não mudou.

## Tela (`/account?tab=notifications`)

- Lista em grade única (`minmax(0,1fr) 3.5rem 5rem`), com `SettingsSection`, `HookFormSwitch`, `HookFormInput`,
  `HookFormSelect` e `Skeleton`. Sem cor, fonte ou motion nova. A área de toque das chaves cresce por pseudo-elemento.
- Estados da coluna: carregando, servidor sem push, erro, sem dispositivo e pronto.

## Desvios do plano

- `AccountDTO` passou a ser `Omit<UserWithAuthDTO, "preferences"> & …`. Com a interseção antiga, o typecheck da API
  falhava em `account-avatar.ts:75`, porque `quietHours.timeZone` é `string | null` na leitura e `string` no patch.
- Desligar o silêncio também chama `resetField` nos três campos escondidos. Só a regra do payload não cobria o caso
  "ligar, digitar, desligar sem salvar, religar".
- O seletor de fuso usa os textos de busca que o `Select` já tem no dicionário, sem chave nova.
- O nome do tipo virou texto simples, como no trecho 10.5. Clicar no nome não liga mais a chave.

## Validação

- `pnpm turbo run lint typecheck test`: 27 de 27 tasks. api 208 arquivos e 2812 testes, app 242 e 2186, sdk 4 e 22,
  contrato 45 e 965, i18n 4 e 33.
- `pnpm check`: 1734 arquivos, nada a corrigir.
- `pnpm --filter api test apiErrorCodes`: 2 testes.
- `test:emulator` não rodou. Nada aqui toca regra, índice ou serialização.
- Sem smoke local: o worktree não tem `.env`. Nenhuma afirmação visual foi medida.

## A verificar no `/test`

Os fluxos F1 a F8 da seção 8 do plano, todos. Em especial:

- 390 px nos três estados com coluna diferente: sem rolagem horizontal, o cabeçalho "No celular ou navegador" quebra em
  5rem e os nomes longos não encostam nas chaves.
- Claro e escuro: chave de push desabilitada ligada e desligada se distingue da ativa.
- A área de toque ampliada não sobrepõe a chave vizinha (repro: clicar entre as duas colunas e entre duas linhas).
- O link "Ir para a ativação" rola até a seção sem esconder o título sob a barra.
- Seletor de fuso com a lista inteira (mais de 400 opções): tempo para abrir, filtrar e escolher pelo teclado. Os
  testes em jsdom mockam a consulta de dispositivos e não abrem a lista.
- Primeiro dispositivo inscrito: as chaves aparecem sem recarregar e a edição não salva continua.
- Envio real no emulador: silêncio e push desligado sem `[push] sent` no log da API (F5 e F6).
- Java: o padrão da máquina é o 17 e os emuladores pedem o 21, instalado em
  `/Library/Java/JavaVirtualMachines/zulu-21.jdk`.

## Lacunas de teste

- O `reset` amarrado a `preferences.notifications` (releitura da conta não apaga edição) não tem teste.
- A transição de "sem dispositivo" para "pronto" não tem teste; os estados são testados um a um.

## Proposta de commits

A ordem segue sdk, api, app. O i18n vem antes da tela porque o formulário não compila sem as chaves.

1. `refactor(kanban-contract): export the clock time and time zone schemas`: `cycleSchedule.ts`.
2. `feat(sdk): share the notification copy and path with the api`: `describe.ts`, `notification/index.ts`.
3. `refactor(app): use the notification copy from the sdk`: `shared/lib/notifications.ts`, `NotificationItem.tsx`,
   `useBrowserNotifications.ts`, `notificationCopy.test.ts`.
4. `feat(sdk): add push switches and quiet hours to the notification preferences`: `notification.ts`, `push.ts`,
   `user.ts`, `account.ts`, `notificationPreferences.test.ts`.
5. `feat(api): store push switches and quiet hours`: `account.schema.ts`, `account/route.ts`, `accountSchema.test.ts`,
   `accountRoute.test.ts`.
6. `feat(api): send every notice type to push, filtered by preference and quiet hours`: `push-preferences.ts`,
   `push-notifications.ts`, `board-notifications.ts`, `pushPreferences.test.ts`, `pushNotifications.test.ts`,
   `boardNotifications.test.ts`, `boardNotificationsReadBudget.test.ts`.
7. `feat(internationalization): add push preference and quiet hours copy`: `account.ts`.
8. `feat(app): choose push per notice type and set quiet hours`: os seis arquivos de `account/` e os testes
   `accountFormSchema` e `accountNotificationsForm`.
9. `docs: describe where notification preferences live`: `ARCHITECTURE.md`, `PRE-PRODUCTION.md`.
10. `docs(features): push-preferences`.

Entre o 4 e o 8 o typecheck da API e do app fica quebrado, porque o 4 muda tipos que os dois usam. Se cada commit
precisar compilar sozinho, junte 4, 5, 6, 7 e 8.

## Pendências

Nenhuma de infraestrutura e nenhum bloqueio. Ao juntar com a PR #113, o conflito esperado é o de uma linha em
`notification/index.ts` (plano 10.3).
