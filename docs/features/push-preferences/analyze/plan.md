# Plano: escolher o que chega no celular e em que horário

Spec de origem: [`specs/features/push-preferences.md`](../spec.md).
Branch: `feat/push-preferences`. Plano feito em modo board, dentro de um ciclo, sem perguntas: as decisões estão na
seção 11, com a regra usada.

## 1. Contexto

**Resumo.** Cada tipo de aviso ganha uma segunda chave, a do push, e a pessoa pode ligar um horário em que nenhum push
sai. As duas escolhas ficam no perfil, ao lado das chaves do sino, e a API filtra o envio com os perfis que já leu.

**Problema.** O push sai só para três tipos, a qualquer hora (`packages/sdk/src/types/notification/push.ts:4`,
`apps/api/(shared)/lib/push-notifications.ts:176-182`). O fim do ciclo da noite não chega ao celular, e a falha das 3h
acorda. A única saída hoje é desligar o tipo, o que tira o aviso do sino também.

**Objetivos (corte de MVP da spec, sem alteração):**

1. Duas chaves por tipo na aba Notificações da conta: "No app" e "No celular ou navegador". A segunda depende da
   primeira e guarda a escolha quando a primeira é desligada.
2. Padrão do push: `waiting_input`, `stage_failed`, `pr_conflict` e `cycle_finished` ligados, os outros nove desligados,
   também para contas que já salvaram a aba.
3. Os 13 tipos podem ter push, com o texto e o link que o sino mostra.
4. Horário de silêncio com início, fim e fuso, desligado de fábrica, podendo virar a noite.
5. No silêncio o push não sai e não é enviado depois. O sino recebe normalmente.
6. Vale para todos os dispositivos e todos os boards da pessoa.
7. Conta sem dispositivo vê como ativar no lugar das chaves. Servidor sem push não mostra a coluna nem o silêncio.

**Fora do escopo** (da spec): preferência por board, resumo de manhã, exceção para urgente, dias da semana, mudança no
"Aviso do navegador" e escolha de tipos do canal do Discord.

**Apps impactados:** `packages/kanban-contract` (dois schemas exportados), `packages/sdk`, `apps/api`, `apps/app`,
`packages/internationalization`, dois docs.

**Papel no board.** Nenhum. A preferência é da pessoa: `GET`/`PUT /account` com `requireSessionApi`
(`apps/api/app/(routes)/account/route.ts:120,130`), sempre no perfil do token.

**Dependências externas e env:** nada novo. Usa a chave VAPID e as inscrições que já existem.

### 1.1 Fontes

- Spec, lida inteira.
- `docs/features/web-push-notifications/develop/handoff.md` (como o envio foi montado).
- PR #113, branch `origin/feat/chat-webhook-notifications`, commit `7cdbf310`, aberta em 2026-12-24.
- A página do GitHub citada na spec não foi relida. Ela sustenta a proposta, e nenhum passo daqui depende dela.

**Referências não lidas:** nenhuma necessária.

### 1.2 O que a spec diz e o código corrige

| Spec | Código |
|------|--------|
| "salvar a conta junta as chaves num nível só" | São dois níveis: `preferences` e `preferences.notifications` (`account/route.ts:78-88`). Falta o terceiro, para `push`. |
| A validação de fuso da agenda precisa ficar acessível | `isIanaTimeZone` é privada (`cycleSchedule.ts:40`), mas já existe uma equivalente exportada, `isValidIanaTimeZone`, em `packages/shared/utils/helpers/auth-request-headers.ts:6`, usada em `flow-metrics.schema.ts:20`. O plano segue a spec e exporta os schemas do contrato, porque o de horário `HH:mm` só existe lá. |
| `BoardCycleScheduleForm.tsx:175` preenche o fuso | O formulário do ciclo não tem campo de fuso: mostra o do navegador e grava esse em todo save. Aqui a pessoa define o fuso, então há um campo (decisão 8). |
| O push "usa sempre o corpo normal" | E deixaria o marcador cru na tela: `pushMessageFor` só preenche `stageTitle` (`push-notifications.ts:88-91`), então `{runnerName}` e `{toStageTitle}` nulos sairiam literais nos tipos novos. |

As demais linhas citadas na spec conferem.

## 2. Dados (Firestore)

### 2.1 Forma do documento

Coleção `user`, campo `preferences.notifications`. Duas chaves novas dentro do mapa que já existe:

```jsonc
// user/<id>.preferences.notifications
{
  "stage_failed": true,          // sino, como hoje
  "browser": false,              // aviso do navegador, como hoje
  "push": { "pr_opened": true, "stage_failed": false },
  "quietHours": { "enabled": true, "start": "22:00", "end": "07:00", "timeZone": "America/Sao_Paulo" }
}
```

| Campo | Tipo | Padrão na leitura | Observação |
|-------|------|-------------------|------------|
| `push.<tipo>` | `boolean` | `true` para `waiting_input`, `stage_failed`, `pr_conflict`, `cycle_finished`; `false` para o resto | Só as chaves que a pessoa mudou são gravadas |
| `quietHours` | objeto inteiro ou ausente | `{ enabled: false, start: "22:00", end: "07:00", timeZone: null }` | Gravado inteiro; `timeZone: null` só existe na leitura, para a tela saber que ninguém escolheu |

**Por que dentro de `notifications` e não ao lado.** `mergePreferences` reconstrói `preferences` a partir de
`resolvePreferences`, que devolve só `theme` e `locale` (`account-avatar.ts:19-28`), mais `notifications`. Uma chave
irmã seria apagada no primeiro save de uma API que não a conhece, por exemplo depois de um rollback. Dentro de
`notifications` ela atravessa pelo spread (`route.ts:81-83`), e `resolveNotificationPreferences` de hoje ignora o que
não conhece (`notification.ts:129`).

Nomes considerados: `push` e `quietHours` (escolhidos), `pushTypes` e `silence`.

### 2.2 Gravação

`userRepository.update` chama `.update({ preferences: … })` (`base.repository.ts:207-219`). O `update` do Firestore
troca o campo `preferences` por inteiro, então quem preserva o que não veio é `mergePreferences`. `undefined` não é
problema: o corpo é JSON, o Zod não cria chave ausente, e `omitUndefined` limpa o primeiro nível (`route.ts:153`).

Regra da junção:

- `push`: chave a chave sobre o gravado.
- `quietHours`: substitui o grupo, que chega sempre completo.
- Chaves do sino e `browser`: como hoje.

### 2.3 Contas antigas

| Conta | Gravado | Lido depois |
|-------|---------|-------------|
| Nunca salvou a aba | sem `notifications` | sino e push nos padrões |
| Salvou a aba | 13 chaves do sino e `browser`, sem `push` | push nos padrões. `cycle_finished` ligado no sino passa a ter push |
| Desligou `cycle_finished` no sino | `cycle_finished: false` | `push.cycle_finished` lê `true`, mas o envio exige as duas chaves: nada muda para a pessoa |

Sem backfill, índice, coleção ou regra nova.

### 2.4 Leituras

Nenhuma a mais. `resolveAudience` já lê os perfis (`board-notifications.ts:78`) e `emitBoardNotifications` já resolve as
preferências (`:141-146`). O filtro usa esse mapa. A consulta de `pushSubscription` passa a ser pulada também quando
todos os destinatários estão em silêncio ou desligaram o push, porque `pushNotifications` volta cedo com lista vazia
(`push-notifications.ts:183`).

## 3. Contrato

### 3.1 `@repo/kanban-contract`

`cycleSchedule.ts` passa a exportar `clockTimeSchema` e `timeZoneSchema`, extraídos de `cycleScheduleInputSchema`
(`:52` e `:59`), que passa a usá-los. O comportamento da agenda não muda. `index.ts:22` já reexporta o arquivo.

### 3.2 `@repo/sdk`

- `notification.ts`: `NotificationQuietHours`, `NotificationPreferences` com `push` e `quietHours`,
  `NotificationPreferencesPatch` (o parcial em profundidade, usado na gravação e no documento), padrões novos e
  `resolveNotificationPreferences` cobrindo os dois grupos.
- `push.ts`: saem `PUSH_NOTIFICATION_TYPES` e `PushNotificationType`. A lista vira padrão em `notification.ts`.
- `describe.ts`: arquivo novo, cópia byte a byte do da PR #113 (seção 10.3).
- `user.ts:8` e `account.ts:18`: `Partial<NotificationPreferences>` vira `NotificationPreferencesPatch`.

### 3.3 Quem lê as preferências ou a lista fixa

Levantado com `grep` por `NotificationPreferences`, `PUSH_NOTIFICATION_TYPES`, `PushNotificationType` e
`preferences.notifications`.

| Consumidor | Muda? |
|------------|-------|
| `packages/sdk/src/types/{notification/notification,notification/push,user/user,account/account}.ts` | Sim |
| `apps/api/(shared)/lib/push-notifications.ts:4,60,83,180` | Sim, sai o filtro por tipo |
| `apps/api/(shared)/lib/board-notifications.ts:144,170` | Sim, entra o filtro |
| `apps/api/(shared)/lib/account-avatar.ts:75` | Não: o `GET /account` devolve os grupos novos pelo resolvedor |
| `apps/api/(shared)/validation/account.schema.ts:12` | Sim |
| `apps/api/app/(routes)/account/route.ts:71` | Sim |
| `apps/api/(shared)/mappers/user.mapper.ts:77` (`toSessionUser`) | Não: repassa `preferences` cru só para a própria sessão |
| `account/(validations)/accountFormSchema.ts:79` e `(components)/AccountNotificationsForm.tsx` | Sim |
| `shared/components/notifications/BrowserNotificationsBridge.tsx:12` | Não: lê só `browser` |
| `shared/hooks/useBrowserNotifications.ts` | Só o import de `describeNotification` |
| `apps/app/public/sw.js` | Não: mostra `title`, `body`, `url` e `reply` do que chegar; não conhece tipo |
| `shared/components/ui/ProfileDropdown.tsx` | Não: usa a inscrição para sair da conta, não a preferência |
| `apps/e2e/tests/accountSettings.spec.ts`, `a11yDark.spec.ts` | Não: abrem `profile` e `preferences`, nunca `notifications` |
| Seed (`pnpm seed`) | Não há preferência nem inscrição no seed |
| Testes: `accountRoute`, `accountAvatar`, `accountSchema`, `boardNotifications`, `boardNotificationsReadBudget`, `pushNotifications` (api); `accountNotificationsForm`, `notificationCopy`, `accountFormSchema`, `browserNotificationsBridge` (app) | Ver seção 7 |

O TypeScript acusa os usos das exportações removidas. Quem produz aviso passa por `emitBoardNotifications`, o único
chamador de `pushNotifications` em produção.

## 4. API (`apps/api`)

Nenhuma rota nova. `PUT /account` aceita os grupos novos e `GET /account` os devolve resolvidos.

**Validação** (`account.schema.ts`): `push` é um objeto estrito e parcial com os 13 tipos. `quietHours` é estrito, com
os quatro campos obrigatórios, e recusa `start === end`. O `.strict()` atual recusa hoje `push` e `quietHours`; é por
isso que a API sobe antes do app.

| Situação | Resposta |
|----------|----------|
| Tipo desconhecido em `push`, valor não booleano, chave extra | `400 VALIDATION_FAILED` |
| `quietHours` sem algum campo, horário fora de `HH:mm`, fuso que o servidor não conhece, início igual ao fim | `400 VALIDATION_FAILED` |
| Falha ao gravar | `500 ACCOUNT_UPDATE_FAILED`, como hoje |

Nenhum código novo. `VALIDATION_FAILED` já tem texto em `apiErrors` (`utils.ts:29`), e o formulário barra esses casos
antes, com a mensagem no campo.

**Silêncio.** `isQuietAt(quietHours, instant)` converte o instante para `HH:mm` no fuso gravado e compara textos:

- mesmo dia (`start < end`): `start <= agora < end`;
- vira a noite (`start > end`): `agora >= start || agora < end`.

Início incluso e fim excluso, no minuto. Trabalhar com a hora de parede resolve o horário de verão sem cálculo de
diferença: na volta, a 01:30 repetida cai na regra nas duas vezes; na ida, a hora que não existe nunca aparece. Medido
em Node 22 com `America/New_York`: `2026-11-01T05:30Z` e `06:30Z` dão `01:30`, e `2026-03-08T07:00Z` dá `03:00`.

**Fuso gravado inválido.** O `PUT` valida, então só acontece com dado mexido à mão ou se uma versão futura do Node
deixar de conhecer o nome. `Intl.DateTimeFormat` lança `RangeError` (medido). `acceptsPush` captura, registra
`[push] quiet-hours-invalid` com o nome do erro e deixa o push sair. O contrário calaria o celular para sempre sem
ninguém saber.

**Ordem no envio.** O filtro roda em `emitBoardNotifications`, depois de gravar e antes de `pushNotifications`. No
silêncio não se cria `pushReplyToken`, já que `withReply` nem é chamado.

**Texto e link.** `pushMessageFor` passa a usar `describeNotification` e `notificationPath` do SDK. A exceção que
continua é a pergunta com recomendação: `withReply` troca o corpo pelo texto da pergunta, comportamento entregue em
`ask-reply-from-notification`.

## 5. Front-end (`apps/app`)

Sem rota, `queryKey` ou hook novo. O formulário passa a chamar `useListPushSubscriptions`, a mesma consulta que
`AccountPushDevices` já faz na mesma aba, então não há requisição a mais.

### 5.1 Tela

`Tela · preferências de aviso da conta (/account?tab=notifications) · estados: carregando, sem dispositivo, servidor sem push, erro, cheio`

Escopo App screens do `hallmark` e playbook `operate` do `ui-design`, sobre os tokens do design system travados em
`design-overhaul`. Sem busca de referência visual da Uizze, sem cor, fonte ou motion nova. Componentes reutilizados:
`SettingsSection`, `HookFormSwitch`, `HookFormInput`, `HookFormSelect`, `Skeleton`, `Footer`.

Ordem das seções: Avisos dos boards, Horário de silêncio, Aviso do navegador, botão Salvar, Celular e aba fechada.

```
390 px
┌ Avisos dos boards ─────────────────────┐
│ Vale para todos os boards…             │
│                      No app  No celular│
│                              ou        │
│                              navegador │
│ Etapa falhou          (●)      (●)     │
│ ────────────────────────────────────── │
│ PR aberta             (●)      ( )     │
│ ────────────────────────────────────── │
│ Card mudou de coluna  ( )      ( ) desabilitada
└────────────────────────────────────────┘
```

Uma grade só para todas as larguras: `grid-cols-[minmax(0,1fr)_3.5rem_5rem]`. Em 390 px sobram cerca de 160 px para o
nome do tipo, que quebra em até três linhas. Os títulos de coluna são texto comum de 12 px, sem caixa alta. O
interruptor tem 32×18 px, então a área de toque cresce com pseudo-elemento, sem mudar o desenho.

O nome acessível de cada interruptor junta tipo e coluna ("PR aberta: No app"), porque o cabeçalho visual não chega ao
leitor de tela. O cabeçalho fica com `aria-hidden`.

### 5.2 Estados da coluna de push

| Estado | Condição | O que aparece |
|--------|----------|---------------|
| Carregando | consulta sem dado e sem erro | cabeçalho e um `Skeleton` por linha no lugar da chave; a grade já tem a largura final |
| Servidor sem push | `publicKey === null` | só a coluna do sino, sem Horário de silêncio, com a descrição atual da seção |
| Erro | sem dado e com erro | igual ao anterior; o erro já aparece em Celular e aba fechada (`AccountPushDevices.tsx:86-94`) |
| Conta sem dispositivo | `devices.length === 0` | coluna do sino e, acima da lista, a explicação com um link para a seção de ativação |
| Pronto | pelo menos um dispositivo na conta | as duas colunas, mesmo que este navegador não esteja inscrito |

A condição é a conta, não o navegador: a preferência vale para todos os dispositivos, e quem inscreveu o celular
precisa poder configurá-lo pelo computador. Que este navegador não está inscrito já se vê na seção de dispositivos, no
botão "Receber no celular e com a aba fechada" (`AccountPushDevices.tsx:62-82`).

Inscrever o primeiro dispositivo atualiza o cache por `setQueryData` (`usePushSubscriptionCrud.tsx:36`), então as chaves
aparecem na hora, e o que estava editado e não salvo continua no formulário.

O Horário de silêncio aparece sempre que o servidor tem push, com ou sem dispositivo, como a spec pede.

### 5.3 Tipo desligado no app

A chave do push fica desabilitada e continua mostrando a escolha guardada. `disabled` vai só no `Switch` (como o
`HookFormSwitch` já faz, em `rest`), nunca no `Controller`: o `Controller` desabilitado devolve `undefined` e apagaria a
escolha.

### 5.4 Horário de silêncio

- Interruptor. Desligado, os campos não aparecem. Ligado, dois `HookFormInput type="time"` (22:00 e 07:00) e o fuso.
- Fuso: `HookFormSelect` com busca, opções de `Intl.supportedValuesOf("timeZone")` mais o fuso gravado e o do navegador,
  que podem não estar na lista (`UTC` não está, medido). Na primeira vez vem o do navegador, por
  `resolveBrowserTimeZone`. Depois vale o gravado: abrir a conta numa viagem não troca o fuso sozinho.
- A seção só renderiza depois da consulta de inscrições, que roda no cliente. A lista do Node e a do navegador não se
  cruzam na hidratação.
- Erros no campo: horário inválido no próprio, início igual ao fim no Fim. Só validam com o silêncio ligado.
- Desligar guarda o último horário salvo e descarta o que foi editado e não salvo. Assim um campo escondido nunca trava
  o botão Salvar.

### 5.5 O que é enviado

`toNotificationsRequest(values, saved)`, função pura:

- sino e `browser`: todas as chaves, como hoje;
- `push`: só as chaves diferentes das salvas;
- `quietHours`: o grupo inteiro, só se mudou.

Com isso, salvar com a coluna escondida não grava push, e uma conta que nunca mexeu no push segue os padrões.

O `reset` do formulário passa a depender de `account?.preferences.notifications`, não de `account`. A `avatarUrl`
assinada muda a cada leitura, e hoje isso limpa edições não salvas quando a conta é relida. O React Query mantém a
referência do objeto interno que não mudou.

### 5.6 i18n

Bloco `notifications` de `packages/internationalization/translations/apps/app/pages/common/account.ts:70-181`. Árvore
na seção 10.6. Sem `apiErrors` novo. O dicionário do sino (`shared/notifications.ts`) não muda.

## 6. Autorização e segurança

- `PUT /account` grava só no perfil do token, e o `.strict()` continua recusando chave estranha. Nenhum id no corpo.
- Horário e fuso dizem a rotina da pessoa. Só o próprio `GET /account` e o `GET /auth/me` da sessão os devolvem. A
  lista de membros não lê `preferences`. O log do fuso inválido leva só o nome do erro.
- Os tipos novos não ampliam o público: o push sai para os mesmos destinatários do sino, já filtrados por papel. O
  corpo passa a levar nome de check da CI e login do dono da agenda, dados que o sino da mesma pessoa mostra. O corpo é
  cifrado de ponta a ponta até o navegador.
- Regras do Firestore, Arcjet e CORS: nada muda.

## 7. Testes

Todos unitários. Nada aqui depende de índice, regra ou serialização real, então nenhum pede emulador.

| Workspace | Arquivo | O que prova |
|-----------|---------|-------------|
| contrato | `cycleSchedule.test.ts` (existente) | Continua verde sem edição: a extração não mudou a agenda |
| sdk | `__tests__/notificationPreferences.test.ts` (novo) | Documento vazio, antigo com as 14 chaves e parcial; `push` ou `quietHours` malformados caem no padrão; padrões do push são os quatro tipos; o resultado não compartilha objeto com os padrões |
| api | `__tests__/pushPreferences.test.ts` (novo) | `isQuietAt`: desligado, mesmo dia, vira a noite, minuto do início (dentro), minuto antes do fim (dentro), minuto do fim (fora), dois fusos no mesmo instante, meia-noite, ida e volta do horário de verão. `acceptsPush`: combinações das duas chaves e fuso inválido, que deixa sair e registra |
| api | `accountSchema.test.ts` | Aceita `push` parcial e `quietHours` completo; recusa tipo estranho, campo faltando, `24:00`, `7:00`, fuso inexistente, início igual ao fim |
| api | `accountRoute.test.ts` | Salvar só `push.pr_opened` mantém as outras chaves de `push`, o sino e `quietHours`; salvar só `quietHours` mantém `push`; mudar o tema mantém tudo |
| api | `accountAvatar.test.ts` | Sem edição: compara com os padrões e segue verde |
| api | `boardNotifications.test.ts` | Push desligado e sino ligado: grava e não envia. Em silêncio: grava e não envia, sem afetar outro membro. Tipo novo ligado: envia. `cycle_finished` sai com documento antigo e não sai para quem o desligou no sino |
| api | `boardNotificationsReadBudget.test.ts` | Caso novo: todos em silêncio não leem `pushSubscription` nem criam `pushReplyToken`. Usar `not.toContain`, e não a lista completa, para não depender da leitura que a PR #113 acrescenta. Os casos atuais ficam iguais |
| api | `pushNotifications.test.ts` | O caso "types outside the cut" sai. Entram: lista vazia não lê nada; para cada um dos 13 tipos, título, corpo e `url` iguais aos de `describeNotification` e `notificationPath`; falha de ciclo e de descoberta; `owner_lost`; `runnerName` nulo sem marcador cru |
| app | `notificationCopy.test.ts` | Versão da PR #113 (só o import muda) |
| app | `accountFormSchema.test.ts` | Silêncio desligado não valida campos; ligado recusa horário vazio e início igual ao fim no campo certo. `toNotificationsRequest`: nada mudou, uma chave mudou, silêncio desligado com campo inválido, primeira gravação com o fuso do navegador |
| app | `accountNotificationsForm.test.tsx` | Os cinco estados da coluna; push desabilitado com o sino desligado e escolha mantida ao religar; payload sem `push` nem `quietHours` quando nada mudou. Os casos atuais trocam o nome acessível e ganham o mock de `useListPushSubscriptions` |
| app | `accountPushDevices.test.tsx`, `accountTabs.test.tsx`, `browserNotificationsBridge.test.tsx`, `serviceWorker.test.ts` | Sem edição prevista |

Comandos: `pnpm --filter <workspace> test` em cada um e, no fim, `pnpm turbo run lint typecheck test`.

## 8. O que o `/test` vai percorrer

**Preparação.** Emulador, `pnpm seed`, api e app. No emulador a API usa uma chave VAPID de desenvolvimento
(`web-push-config.ts:62-80`), então a coluna já aparece.

- Sem dispositivo: a conta do seed como está.
- Com dispositivo: `POST /push-subscriptions` com um endpoint falso em `https://fcm.googleapis.com/fcm/send/qa-1` e
  chaves P-256 geradas na hora. O envio a esse endereço volta 404 ou 410, e a API apaga a inscrição: refazer o `POST`
  antes de cada fluxo de envio.
- Servidor sem push: subir a API com `WEB_PUSH_VAPID_PRIVATE_KEY` inválida, que desliga o push até no emulador.

**Fluxos:**

- F1, sem dispositivo: a explicação no lugar das chaves; o link leva à seção de ativação; o silêncio aparece.
- F2, com dispositivo e este navegador não inscrito: duas colunas, com o botão de ativar na seção de baixo.
- F3, dependência: desligar "No app" de Etapa falhou desabilita a outra chave; religar devolve a escolha. Salvar,
  recarregar e conferir.
- F4, silêncio: ligar, ver 22:00, 07:00 e o fuso do navegador; início igual ao fim mostra o erro no Fim; salvar;
  recarregar; desligar com o Início vazio e salvar sem erro.
- F5, envio: com o silêncio cobrindo a hora atual, provocar uma etapa com falha. O sino mostra o aviso e o log da API
  não traz `[push] sent`. Mudar o silêncio para outro intervalo e provocar outra falha: o log traz `[push] sent`.
- F6, "PR aberta" ligada no app e desligada no push: aparece no sino e não há `[push] sent`.
- F7, servidor sem push: uma coluna só, sem silêncio, e salvar não mexe em `push` no documento.
- F8, conta antiga: gravar no emulador as 14 chaves do formato atual, com `cycle_finished: false`, e conferir as chaves
  lidas.

**Combinações:** claro, escuro e 390 px em F1, F2 e F4. Teclado: `Tab` percorre as chaves linha a linha, e o seletor de
fuso filtra e escolhe sem mouse.

**Sem infra externa vira 🔒:** o toque num aparelho real abrir ciclo, descoberta e configuração. O link é provado por
teste unitário, e o service worker não muda.

## 9. Critérios de aceite

# Critérios de Aceite (Checklist)

- [ ] **Duas chaves por tipo**
  Com pelo menos um dispositivo na conta e push no servidor, cada um dos 13 tipos mostra "No app" e "No celular ou
  navegador". O nome acessível de cada interruptor diz o tipo e a coluna, então o leitor de tela distingue os 26.

- [ ] **O push depende do app e guarda a escolha**
  Com "No app" desligado, a chave do push fica desabilitada e nenhum push daquele tipo sai. Religar "No app", na mesma
  visita ou depois de salvar e recarregar, devolve a chave do push ao valor que ela tinha, ligado ou desligado.

- [ ] **Padrões para conta nova**
  Sem nada gravado, o push vem ligado em Agente com perguntas, Etapa falhou, PR em conflito e Ciclo encerrado, e
  desligado nos outros nove. `GET /account` devolve os 13 valores em `notifications.push`.

- [ ] **Padrões para conta que já salvou a aba**
  Um documento com todas as chaves do sino e sem `push` recebe os mesmos padrões, sem script. Quem tinha `cycle_finished:
  false` continua sem o aviso no sino e sem push de fim de ciclo. Nenhuma chave do sino muda de valor.

- [ ] **Sino ligado e push desligado**
  Com "PR aberta" ligada no app e desligada no push, a abertura de uma PR grava a notificação e não envia nada ao
  serviço de push. Outro membro do mesmo board com o push ligado recebe o dele.

- [ ] **Texto igual ao do sino nos 13 tipos**
  Para cada tipo, título e corpo do push são os que o sino mostra. Ciclo e descoberta que falham usam o texto de falha,
  e a agenda desligada por perda de papel cita o login do dono. Nenhum marcador como `{runnerName}` aparece, mesmo com
  parâmetro nulo. A pergunta com recomendação continua com a pergunta no corpo.

- [ ] **Link igual ao do sino nos 13 tipos**
  O endereço do push é o do sino: card para os tipos de tarefa e para runner fora do ar, `cycles/<id>` para fim de
  ciclo, `discoveries/<id>` para descoberta e `settings` para agenda que não começou.

- [ ] **Silêncio que vira a noite**
  Com silêncio das 22:00 às 07:00 em `America/Sao_Paulo`, uma falha às 22:00 ou às 06:59 aparece no sino e não gera
  push. Às 21:59 e às 07:00 gera. O push do intervalo não é enviado depois.

- [ ] **Silêncio no mesmo dia**
  Com 13:00 às 14:00, o push não sai entre 13:00 e 13:59 e sai às 12:59 e às 14:00.

- [ ] **Fuso e horário de verão**
  O mesmo instante é avaliado no fuso de cada pessoa: um membro em silêncio não cala outro em fuso diferente. Na virada
  do horário de verão vale o relógio local, inclusive na hora repetida.

- [ ] **Fuso gravado que o servidor não conhece**
  O push sai, o log traz `[push] quiet-hours-invalid` com o nome do erro e nada mais, e os outros destinatários recebem
  normalmente. A gravação da notificação não falha.

- [ ] **Início igual ao fim**
  O formulário mostra a mensagem no campo Fim e não envia. Um `PUT /account` direto com os dois iguais responde
  `400 VALIDATION_FAILED` e não altera o documento.

- [ ] **Valores inválidos na API**
  `push` com tipo desconhecido ou valor não booleano, `quietHours` sem um dos quatro campos, `24:00`, `7:00`, fuso vazio
  ou inexistente respondem `400 VALIDATION_FAILED`. Sem sessão, `401 AUTH_INVALID_TOKEN`.

- [ ] **Salvar uma parte não apaga a outra**
  Um `PUT` só com `push.pr_opened` mantém as outras chaves de `push`, as do sino, `browser`, o silêncio, o tema e o
  idioma. Um `PUT` só com `quietHours` mantém `push`. Trocar o tema na aba Preferências mantém tudo em `notifications`.

- [ ] **Fuso preenchido e preservado**
  Na primeira vez que a pessoa liga o silêncio, o fuso vem com o do navegador. Depois de salvo, abrir a conta em outro
  fuso mostra o gravado, e salvar outra chave não o troca.

- [ ] **Desligar o silêncio**
  Desligar com um campo de horário vazio ou inválido salva sem erro. Ao religar, o último horário salvo volta.

- [ ] **Conta sem dispositivo**
  No lugar das chaves de push aparece a explicação, com link para a seção de ativação. Salvar nesse estado não grava
  `push`. Ao ativar o primeiro dispositivo, as chaves aparecem sem recarregar, e as edições não salvas continuam na tela.

- [ ] **Este navegador não inscrito, mas a conta tem dispositivo**
  As chaves de push aparecem e funcionam. A seção de dispositivos oferece ativar este navegador.

- [ ] **Servidor sem push**
  Sem chave VAPID, a coluna, o silêncio e a seção de dispositivos não aparecem, e a descrição da seção não cita o push.
  O sino e o aviso do navegador funcionam como antes. Um `PUT` com `push` ainda é aceito e guardado.

- [ ] **Falha ao carregar os dispositivos**
  A coluna e o silêncio não aparecem, a seção de dispositivos mostra o erro traduzido, e salvar as chaves do sino
  funciona sem alterar `push` nem `quietHours`.

- [ ] **Leituras do Firestore**
  Um evento que gera push custa as mesmas leituras de hoje. Com todos os destinatários em silêncio ou com o push
  desligado, a consulta de `pushSubscription` não acontece e nenhum `pushReplyToken` é criado.

- [ ] **Cópias que não se confundem**
  "No celular ou navegador" diz que chega com o painel fechado, nos dispositivos inscritos. "Aviso do navegador" diz que
  depende do painel aberto e não segue o silêncio. O texto de Celular e aba fechada não cita mais três tipos.

- [ ] **Clique repetido**
  Durante o salvamento o botão fica ocupado e um segundo clique não envia outra requisição.

- [ ] **Tema e tela estreita**
  Em claro e escuro, as chaves desabilitadas se distinguem das ativas. Em 390 px não há rolagem horizontal, as duas
  colunas cabem e os nomes longos quebram sem encostar nas chaves.

## 10. Blueprint técnico

### 10.1 `packages/kanban-contract/src/cycleSchedule.ts`

```ts
export const clockTimeSchema = z.string().regex(TIME);
export const timeZoneSchema = z.string().min(1).max(64).refine(isIanaTimeZone);

export const cycleScheduleInputSchema = z.object({
    enabled: z.boolean(),
    time: clockTimeSchema,
    // days, specCount: iguais
    timeZone: timeZoneSchema,
    options: cycleScheduleOptionsSchema,
}).strict();
```

### 10.2 `packages/sdk/src/types/notification/notification.ts`

```ts
type NotificationSwitches = Record<NotificationType, boolean>;

/** `HH:mm` on the person's clock; an end before the start means the next morning. */
export type NotificationQuietHours = {
    enabled: boolean;
    start: string;
    end: string;
    /** IANA name. `null` until the person saves one. */
    timeZone: string | null;
};

/** One switch per type for the bell, the same again for push, and `browser` for the native notification. */
export type NotificationPreferences = NotificationSwitches & {
    browser: boolean;
    push: NotificationSwitches;
    quietHours: NotificationQuietHours;
};

/** What is stored and what an update may carry: any subset, down to a single push switch. */
export type NotificationPreferencesPatch = Partial<
    NotificationSwitches & { browser: boolean }
> & {
    push?: Partial<NotificationSwitches>;
    quietHours?: NotificationQuietHours & { timeZone: string };
};
```

`DEFAULT_NOTIFICATION_PREFERENCES` ganha `push`, com os 13 tipos escritos (quatro em `true`), e
`quietHours: { enabled: false, start: "22:00", end: "07:00", timeZone: null }`.

```ts
const recordOf = (raw: unknown): Record<string, unknown> =>
    raw !== null && typeof raw === "object" && !Array.isArray(raw)
        ? (raw as Record<string, unknown>)
        : {};

function resolveSwitches<Switches extends Record<string, boolean>>(
    defaults: Switches,
    stored: Record<string, unknown>
): Switches {
    return Object.fromEntries(
        Object.entries(defaults).map(([key, fallback]) => [
            key,
            typeof stored[key] === "boolean" ? stored[key] : fallback,
        ])
    ) as Switches;
}

export function resolveNotificationPreferences(raw: unknown): NotificationPreferences {
    const stored = recordOf(raw);
    const { push, quietHours, ...switches } = DEFAULT_NOTIFICATION_PREFERENCES;
    return {
        ...resolveSwitches(switches, stored),
        push: resolveSwitches(push, recordOf(stored.push)),
        quietHours: resolveQuietHours(stored.quietHours, quietHours),
    };
}
```

`resolveQuietHours` devolve o grupo gravado quando `enabled` é booleano e os outros três são texto; senão, uma cópia do
padrão. `NOTIFICATION_PREFERENCE_KEYS` deixa de existir. O SDK só importa tipos do contrato hoje, e continua assim: o
nome do fuso é conferido na API.

### 10.3 Texto e link compartilhados com o sino, e a PR #113

A PR #113 já criou `packages/sdk/src/types/notification/describe.ts`, com `describeNotification(copy, notification)`,
`notificationPath(notification)`, `notificationTextParam` e `isNotificationType`, e tirou as versões do app. São
exatamente as funções de que o push precisa. Esta branch traz os mesmos bytes:

```bash
git fetch origin
git show "origin/feat/chat-webhook-notifications:packages/sdk/src/types/notification/describe.ts" \
  > packages/sdk/src/types/notification/describe.ts
git diff origin/main...origin/feat/chat-webhook-notifications -- \
  apps/app/shared/lib/notifications.ts \
  apps/app/shared/components/notifications/NotificationItem.tsx \
  apps/app/shared/hooks/useBrowserNotifications.ts \
  apps/app/__tests__/notificationCopy.test.ts | git apply
```

Se a #113 já estiver na `main` na hora do `/develop`, o merge da base traz tudo e este passo some. Se a branch dela
tiver sumido sem merge, escrever `describe.ts` movendo as funções de `apps/app/shared/lib/notifications.ts:41-73,133-187`
com esses nomes. Não editar as cópias: um byte diferente transforma o merge limpo em conflito.

| Arquivo | Merge com a #113, em qualquer ordem |
|---------|--------------------------------------|
| `describe.ts`, os três arquivos do app e `notificationCopy.test.ts` | Limpo, conteúdo idêntico dos dois lados. Nenhum mudou na `main` desde a base da #113 |
| `packages/sdk/src/types/notification/index.ts` | Conflito de uma linha: a #113 insere `./chatWebhook` e `./describe` no mesmo ponto. Resolver ficando com as duas linhas dela |
| `apps/api/(shared)/lib/board-notifications.ts` | Limpo, simulado com `git merge-file` sobre as três versões: ela mexe no início de `emitBoardNotifications`, esta no `schedulePush` do fim |
| `boardNotifications.test.ts`, `boardNotificationsReadBudget.test.ts` | Limpo se os casos novos entrarem no fim dos blocos. A #113 mexe no topo e nas listas de leitura |
| `push-notifications.ts`, `notification.ts`, `push.ts`, `account.ts` (i18n), `cycleSchedule.ts` | A #113 não toca |
| `docs/PRE-PRODUCTION.md` | Limpo, seções distantes |

O silêncio não afeta o Discord: `sendChatNotices` roda antes de ler os membros, sem preferência de ninguém.

### 10.4 API

`apps/api/(shared)/lib/push-preferences.ts` (novo):

```ts
const clockTimeIn = (instant: Date, timeZone: string): string =>
    new Intl.DateTimeFormat("en-GB", {
        timeZone,
        hourCycle: "h23",
        hour: "2-digit",
        minute: "2-digit",
    }).format(instant);

/** Throws when the runtime does not know the zone. */
export function isQuietAt(
    { enabled, start, end, timeZone }: NotificationQuietHours,
    instant: Date
): boolean {
    if (!enabled || timeZone === null) {
        return false;
    }
    const clock = clockTimeIn(instant, timeZone);
    return start < end
        ? clock >= start && clock < end
        : clock >= start || clock < end;
}

export function acceptsPush(
    preferences: NotificationPreferences,
    type: NotificationType,
    now: Date
): boolean {
    if (!(preferences[type] && preferences.push[type])) {
        return false;
    }
    try {
        return !isQuietAt(preferences.quietHours, now);
    } catch (error) {
        logEvent("push", "quiet-hours-invalid", {
            reason: error instanceof Error ? error.name : "unknown",
        });
        return true;
    }
}
```

`board-notifications.ts:168-173`:

```diff
     schedulePush(() =>
         pushNotifications(
-            writes.filter((_, index) => results[index] === "created"),
+            writes.filter((write, index) => {
+                const accepted = preferences.get(write.userId);
+                return (
+                    results[index] === "created" &&
+                    accepted !== undefined &&
+                    acceptsPush(accepted, write.type, now)
+                );
+            }),
             now
         )
     );
```

`push-notifications.ts`: saem `isPushType`, `textParam` e o `pushable` tipado. `interpolate` fica, porque `withReply` a
usa. A função volta cedo com `keys === null || written.length === 0`.

```ts
function pushMessageFor(input: EmitNotificationInput, now: Date): PushMessage {
    const locale = resolveLocale(null);
    const { title, body } = describeNotification(
        globalTranslations[locale].apps.app.shared.notifications,
        input
    );
    return {
        id: notificationDocumentId(input) ?? `${input.type}_${input.userId}_${now.getTime()}`,
        title,
        body,
        url: `/${locale}${notificationPath(input) ?? ""}`,
    };
}
```

`account.schema.ts`:

```ts
const typeSwitches = Object.fromEntries(
    NOTIFICATION_TYPES.map((type) => [type, z.boolean()])
) as Record<NotificationType, z.ZodBoolean>;

const quietHoursSchema = z
    .object({
        enabled: z.boolean(),
        start: clockTimeSchema,
        end: clockTimeSchema,
        timeZone: timeZoneSchema,
    })
    .strict()
    .refine(({ start, end }) => start !== end);

export const notificationPreferencesSchema = z
    .object({
        ...typeSwitches,
        browser: z.boolean(),
        push: z.object(typeSwitches).strict().partial(),
        quietHours: quietHoursSchema,
    })
    .strict()
    .partial();
```

`account/route.ts`, em `mergePreferences`:

```diff
     const mergedNotifications = notifications
-        ? { ...storedNotifications, ...notifications }
+        ? {
+              ...storedNotifications,
+              ...notifications,
+              ...(notifications.push && {
+                  push: { ...storedNotifications?.push, ...notifications.push },
+              }),
+          }
         : storedNotifications;
```

Exemplo de `PUT /account`:

```json
{ "preferences": { "notifications": { "push": { "pr_opened": true }, "quietHours": { "enabled": true, "start": "22:00", "end": "07:00", "timeZone": "America/Sao_Paulo" } } } }
```

A resposta é o `AccountDTO` inteiro, com `preferences.notifications` resolvido.

### 10.5 App (`apps/app/app/[locale]/(authenticated)/(common)/(pages)/account/`)

| Arquivo | Mudança |
|---------|---------|
| `(validations)/accountFormSchema.ts` | `AccountNotificationsFormValues` (com `quietHours.timeZone: string`), `buildAccountNotificationsSchema(dictionary)`, `notificationsFormValues(saved, browserTimeZone)` e `toNotificationsRequest(values, saved)`. Horário e fuso validados com `clockTimeSchema.safeParse` e `timeZoneSchema.safeParse`, sem repetir a regex |
| `(components)/NotificationTypeSwitches.tsx` (novo) | Lista dos tipos (`TYPE_ORDER` vem do formulário), cabeçalho, explicação sem dispositivo, `Skeleton`. Linha própria com `useWatch({ name: type })` para desabilitar o push |
| `(components)/QuietHoursFields.tsx` (novo) | Interruptor, horários e fuso |
| `(components)/AccountNotificationsForm.tsx` | Usa os dois, lê `useListPushSubscriptions`, monta o estado da coluna e o payload |
| `(components)/AccountPushDevices.tsx` | `<div className="scroll-mt-20" id="push-devices">` em volta da seção, alvo do link |

```ts
type PushColumn = "loading" | "hidden" | "no-device" | "ready";

function pushColumnOf(list: PushSubscriptionsDTO | undefined, failed: boolean): PushColumn {
    if (!list) {
        return failed ? "hidden" : "loading";
    }
    if (list.publicKey === null) {
        return "hidden";
    }
    return list.devices.length === 0 ? "no-device" : "ready";
}
```

```ts
export function toNotificationsRequest(
    { push, quietHours, ...switches }: AccountNotificationsFormValues,
    saved: NotificationPreferences
): NotificationPreferencesPatch {
    const changed = NOTIFICATION_TYPES.filter((type) => push[type] !== saved.push[type]);
    const quiet = quietHours.enabled
        ? quietHours
        : {
              ...saved.quietHours,
              enabled: false,
              timeZone: saved.quietHours.timeZone ?? quietHours.timeZone,
          };
    const quietChanged = quiet.enabled
        ? !saved.quietHours.enabled ||
          (["start", "end", "timeZone"] as const).some((key) => quiet[key] !== saved.quietHours[key])
        : saved.quietHours.enabled;
    return {
        ...switches,
        ...(changed.length > 0 && {
            push: Object.fromEntries(changed.map((type) => [type, push[type]])),
        }),
        ...(quietChanged && { quietHours: quiet }),
    };
}
```

Linha da lista:

```tsx
<li className={cn("grid min-h-11 items-center gap-x-3 py-2", gridColumns)}>
    <span className="text-sm">{typeCopy.label}</span>
    <div className="flex justify-center">
        <HookFormSwitch<AccountNotificationsFormValues>
            aria-label={fill(copy.switchLabel, { type: typeCopy.label, channel: copy.channels.app })}
            className="relative after:absolute after:-inset-3 after:content-['']"
            description={typeCopy.description}
            name={type}
        />
    </div>
    {/* push: name={`push.${type}`}, disabled={!appOn}; ou <Skeleton className="h-[1.15rem] w-8" /> */}
</li>
```

`fill` hoje é local de `PushDeviceList.tsx:28`; exportar dali em vez de escrever outra.

### 10.6 i18n (`account.ts`, bloco `notifications`)

```ts
typesDescriptionPush:
    "Vale para todos os boards de que você é membro. \"No app\" é o sino. \"No celular ou navegador\" chega nos dispositivos inscritos, mesmo com o painel fechado, e só funciona com \"No app\" ligado.",
channels: { app: "No app", push: "No celular ou navegador" },
switchLabel: "{type}: {channel}",
noDevice: {
    text: "Nenhum dispositivo da sua conta recebe avisos com o painel fechado. Ative um para escolher o que chega no celular ou navegador.",
    link: "Ir para a ativação",
},
quietHours: {
    title: "Horário de silêncio",
    description:
        "Nesse intervalo nada vai para o celular ou navegador. O aviso continua no sino e não é enviado depois. Vale para todos os seus dispositivos e boards.",
    enabled: "Silenciar em um horário",
    start: "Início",
    end: "Fim",
    timeZone: "Fuso horário",
    overnightHint: "Se o fim for antes do início, o silêncio vai até o dia seguinte.",
    validation: {
        time: "Use um horário de 00:00 a 23:59.",
        sameTime: "O fim precisa ser diferente do início.",
        timeZone: "Escolha um fuso horário.",
    },
},
browserQuietNote: "Não segue o horário de silêncio.",
// alteradas
browserDescription:
    "O navegador mostra um aviso quando chega notificação nova e o painel está aberto em alguma aba.",
push: {
    description:
        "Os avisos marcados em \"No celular ou navegador\" chegam como aviso do sistema nos dispositivos inscritos, mesmo com o painel fechado.",
},
```

`typesDescription` fica como está e aparece quando a coluna está escondida. `browserQuietNote` completa a descrição do
"Aviso do navegador" só quando o Horário de silêncio está na tela.

### 10.7 Docs

| Arquivo | Ajuste |
|---------|--------|
| `docs/ARCHITECTURE.md:59-64` | Uma frase em "Escopo de dados": a preferência de aviso (sino, push por tipo e silêncio) fica em `user.preferences.notifications`, vale para todos os boards e é lida com os perfis no momento do envio |
| `docs/PRE-PRODUCTION.md:557-559` | Sem a chave VAPID somem também a coluna de push e o horário de silêncio |
| `docs/SECURITY.md:224`, `README.md:181`, `docs/board/SCREENS.md`, `docs/board/ARCHITECTURE.md` | Nada. `SCREENS.md` não tem linha para a conta e o texto dos outros continua verdadeiro |

### 10.8 Ordem de implementação e commits

1. `refactor(kanban-contract): export the clock time and time zone schemas`
2. `feat(sdk): share the notification copy and path with the api` (`describe.ts`, `index.ts`)
3. `feat(sdk): add push switches and quiet hours to the notification preferences` (sai `PUSH_NOTIFICATION_TYPES`)
4. `feat(api): store push switches and quiet hours` (schema, rota, testes)
5. `feat(api): send every notice type to push, filtered by preference and quiet hours`
6. `refactor(app): use the notification copy from the sdk`
7. `feat(app): choose push per notice type and set quiet hours`
8. `feat(internationalization): add push preference and quiet hours copy`
9. `docs: describe where notification preferences live`
10. `docs(features): push-preferences`

Os passos 3 e 5 quebram o typecheck da API entre si, porque o 3 remove o que `push-notifications.ts` importa. Implemente
os dois antes de rodar o gate. As chaves do passo 8 precisam existir para o 7 compilar; escreva-as antes e commite
depois.

### 10.9 Env e configuração

Nenhuma variável, índice, regra ou TTL.

## 11. Decisões tomadas sem você

| # | Decisão | Regra | Produto? | Alternativa descartada |
|---|---------|-------|----------|------------------------|
| 1 | `push` e `quietHours` ficam dentro de `preferences.notifications`. | `least_impact` | não | Chave irmã em `preferences`: uma API antiga a apagaria no primeiro save |
| 2 | O padrão do push é aplicado na leitura, sem script. `cycle_finished` vem ligado e exige a chave do sino. | `spec` | não | Backfill dos documentos |
| 3 | O app envia só as chaves de push que mudaram, e o silêncio só se mudou. | `least_impact` | não | Enviar o mapa inteiro, que congelaria os padrões e gravaria push de quem nem viu a coluna |
| 4 | O silêncio é gravado como grupo completo; `push` junta chave a chave. | `repo_pattern` | não | Junção campo a campo, que permitiria início igual ao fim montado em dois saves |
| 5 | O filtro fica em `emitBoardNotifications`, com os perfis já lidos. | `least_impact` | não | Reler o perfil em `pushNotifications` |
| 6 | Fuso gravado inválido deixa o push sair e registra no log. | `least_impact` | sim | Tratar como silêncio, que calaria o celular sem ninguém saber |
| 7 | `describe.ts` e os arquivos do app entram idênticos aos da PR #113. | `spec` | não | Função própria na API, que duplicaria o texto do sino e conflitaria |
| 8 | O fuso é um campo com busca, preenchido com o do navegador na primeira vez. | `spec` | sim | O padrão da agenda de ciclos, que regrava o fuso do navegador em todo save e mudaria o silêncio numa viagem |
| 9 | Horário sugerido ao ligar: 22:00 às 07:00. | `spec` | sim | Campos vazios. O exemplo da spec é 22h às 7h |
| 10 | Desligar o silêncio volta ao último horário salvo. | `least_impact` | sim | Validar campos escondidos, que travaria o botão Salvar |
| 11 | As chaves de push aparecem se a conta tem algum dispositivo, mesmo que não seja este. | `spec` | sim | Exigir este navegador inscrito |
| 12 | Conta sem dispositivo ainda vê o Horário de silêncio. | `spec` | sim | Esconder os dois. A spec só esconde o silêncio sem push no servidor |
| 13 | Com erro ao ler os dispositivos, a coluna e o silêncio somem; o erro fica na seção de baixo. | `least_impact` | sim | Mostrar chaves que talvez não tenham efeito |
| 14 | A chave de push desabilitada continua mostrando a escolha guardada. | `spec` | sim | Mostrá-la desligada, o que esconderia a escolha |
| 15 | Início igual ao fim usa `VALIDATION_FAILED`. | `repo_pattern` | não | Código novo. O formulário já mostra a mensagem no campo |
| 16 | Horário e fuso validados pelos schemas da agenda, exportados do contrato. | `spec` | não | `isValidIanaTimeZone` do `@repo/shared`, que não cobre o `HH:mm` |
| 17 | A pergunta com recomendação mantém o corpo próprio no push. | `repo_pattern` | sim | Usar o texto do sino, que tiraria a pergunta entregue em `ask-reply-from-notification` |
| 18 | Textos novos da seção 10.6, com "No app" e "No celular ou navegador" da spec e "dispositivo" para o aparelho, como a tela já usa. | `repo_pattern` | sim | "Aparelho" |

## 12. Riscos e pós-entrega

- **Push em trânsito.** O TTL do envio é de 24 h (`web-push-send.ts:5`). Um push que saiu às 21:50 para um celular sem
  rede pode tocar às 23h. O corte da spec fala do envio, e o serviço de push está fora do alcance da API. Fica fora do
  escopo.
- **Perfil em cache.** `PUT /account` junta com o perfil do guard, guardado até 60 s por processo
  (`guard-cache.ts:9`, `session.ts:26`). Dois saves seguidos em instâncias diferentes podem perder o primeiro. Já
  acontece hoje com o sino e o tema. Esta tarefa não piora a janela, mas há mais campos em jogo.
- **Ordem de publicação.** Um app novo com a API antiga recebe `400` ao salvar push ou silêncio, porque o schema atual é
  estrito. Dura só o intervalo entre os dois deploys e não perde dado.
- **Rollback.** Reverter os commits basta. A API antiga ignora `push` e `quietHours` ao ler e os mantém ao salvar.
- **Offset em vez de nome.** O validador aceita `+03:00`, que o Node 22 trata como fuso válido. O app só envia nomes,
  exceto se um navegador informar offset como fuso. Nada quebra, mas esse fuso não segue horário de verão.
- **Repositório importado e kit:** nada a ajustar.
