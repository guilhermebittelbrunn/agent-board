# Critérios de Aceite (Checklist)

Legenda: ✅ verificado nesta etapa · ❌ falhou · 🔒 não verificado (motivo na linha). O meio vem entre colchetes.

- [x] ✅ **Botão só quando há uma pergunta com recomendação, fora de ciclo** [unit: `boardNotifications`, `pushNotifications`, `notificationReply`]
  A etapa que fecha com `needs_input`, uma pergunta só e `recommended` definido, num card sem `cycleId`, gera o
  push com o botão "Aceitar recomendação" e o corpo com a pergunta e o rótulo da opção recomendada. Com duas ou
  mais perguntas, sem `recommended`, com índice fora das opções ou com o card dentro de ciclo, o push é o de
  hoje, sem `actions` e sem token. O objeto passado a `showNotification` em Chrome real não foi medido (ver
  critério "Confirmação e falha visíveis").

- [x] ✅ **Clique responde como a tela** [unit: `answerCardQuestions`, `pushRepliesRoute`]
  O clique grava um evento `answer` com autor `kind: "person"`, `userId` e `login` de quem recebeu o push, a
  opção do token e o horário do servidor, pelo mesmo helper da rota `answers`. A opção vem do documento do token,
  nunca do corpo da requisição. A gravação real num Firestore com card de verdade não foi exercitada de ponta a
  ponta.

- [x] ✅ **Etapa redisparada pelo caminho normal** [unit: `answerCardQuestions`]
  `resumeAfterAnswer` roda com a pessoa do token depois da resposta. Se o redisparo falhar, a resposta
  continua gravada e a rota devolve 200. Não houve execução de runner real.

- [x] ✅ **Dois cliques não geram duas execuções** [emulador: `pushReplyToken.emulator`, unit: `pushReplyTokenRepository`]
  Com 8 cliques simultâneos no emulador do Firestore, um consome o token e sete recebem
  `PUSH_REPLY_TOKEN_USED` (409). Com tokens diferentes para a mesma pergunta, a segunda resposta recebe
  `CARD_QUESTIONS_NOT_PENDING` e o redisparo não roda de novo (`answerCardQuestions`).

- [x] ✅ **Token de uso único, ligado e com validade** [unit + emulador]
  Formato errado, id desconhecido ou segredo errado devolve `PUSH_REPLY_TOKEN_INVALID` (401); vencido, no
  instante da expiração ou depois, devolve `PUSH_REPLY_TOKEN_EXPIRED` (401). No emulador, o documento guarda
  `expiresAt` e `usedAt` como `Timestamp`, `secretHash` com 64 caracteres hexadecimais e nenhum campo ou trecho
  com o segredo. Log sem token: lido no código, sem teste que o acuse.

- [x] ✅ **Botão só para quem pode responder** [unit: `boardNotifications`]
  Membro `viewer` recebe o push `waiting_input` sem botão e sem token, porque responder exige `operator` ou
  acima. O papel do envio é o último conferido, e a decisão vale no clique.

- [x] ✅ **Papel efetivo conferido no clique** [unit: `pushRepliesRoute`]
  A rota devolve a recusa de `resolveBoardAccess` como veio (`BOARD_REPOSITORY_ACCESS_LOST` 403,
  `BOARD_ROLE_INSUFFICIENT` 403, `BOARD_NOT_FOUND` 404) e não grava nada. Perfil removido devolve 401 e card de
  outro board devolve 404 (ownership).

- [x] ✅ **Pergunta já respondida ou substituída** [unit: `pushRepliesRoute`, `answerCardQuestions`]
  O clique depois de uma resposta pela tela devolve `CARD_QUESTIONS_NOT_PENDING` (409). Card apagado devolve
  `CARD_NOT_FOUND` (404). O comportamento "o worker abre o card" nesses casos está coberto no `serviceWorker.test`
  (qualquer resposta não-ok abre o card).

- [ ] 🔒 **Confirmação e falha visíveis** [unit no `vm` ✅, navegador real 🔒]
  Resposta aceita troca a notificação por "Resposta enviada"; erro, rede ou mais de 8 s abrem o card; se a janela
  não abre, aparece "Não deu para responder pela notificação". O `serviceWorker.test` prova isso com
  `showNotification`/`openWindow` mockados. Notificação nativa não é acionável pelo `agent-browser`, então o
  render real em Chrome desktop e o limite do Firefox ficam para a verificação manual abaixo.

- [x] ✅ **Degradação sem botões e sem configuração** [unit: `serviceWorker`, app `pushRepliesRoute`]
  Payload sem `reply` mostra a notificação de hoje, e o clique no corpo não chama a API. Sem
  `NEXT_PUBLIC_API_URL`, o route handler devolve `PUSH_REPLY_UNAVAILABLE` (503); API fora do ar devolve 502 com o
  mesmo código. Falha ao ler o evento da pergunta manda o push sem botão (`boardNotifications`).

- [x] ✅ **Notificação do sino inalterada** [unit: `boardNotifications`]
  O `reply` não entra no documento da notificação gravada; `emitNotification` monta o documento campo a campo.

- [x] ✅ **Leituras do envio** [unit: `boardNotificationsReadBudget`, `boardNotifications`]
  O evento da pergunta só é lido para card em `waiting_input`, sem ciclo e com uma pergunta pendente. Aviso de
  outro tipo nunca recebe `reply`.

- [x] ✅ **Erros traduzidos** [unit: `apiErrorCodes`, `apiErrorCodesTranslated`]
  Os quatro códigos novos existem em `apiErrors`. `pnpm --filter api test apiErrorCodes`: 2 testes passando.

- [x] ✅ **Action do service worker igual à do contrato** [unit: `serviceWorker`, criado nesta etapa]
  O `sw.js` repete a string `accept-recommendation`. O teste novo lê o `action` do botão gerado pelo worker e o
  compara com `ACCEPT_RECOMMENDATION_ACTION` de `@repo/kanban-contract`; se uma das duas mudar sozinha, o teste
  quebra.

- [ ] 🔒 **Limite de taxa compartilhado pelo relay do app** [não verificável localmente]
  Sem `ARCJET_KEY` na pilha local o limite não roda. Fica para a verificação de produção em
  `docs/PRE-PRODUCTION.md`.

## Roteiro de teste manual

Pré-requisito: Chrome desktop, push ativado no navegador, pilha local (`pnpm stack:up`) ou ambiente de dev com a
chave VAPID configurada, e uma conta de QA. Não anote o token do push em lugar nenhum.

1. Num board com runner, faça o agente chamar `ask` com uma pergunta e `recommended` definido e fechar a etapa com
   `needs_input` (card fora de ciclo). Esperado: notificação nativa com a pergunta e o rótulo recomendado no
   corpo e o botão "Aceitar recomendação".
2. Clique no botão. Esperado: a notificação vira "Resposta enviada"; no card, a resposta aparece com o login da
   pessoa; a etapa volta à fila ou passa a rodar, uma vez só.
3. Repita o passo 1 e responda pela tela antes de clicar no botão. Esperado: o clique abre o card e não cria
   segunda execução.
4. Repita o passo 1 com dois dispositivos da mesma pessoa e clique nos dois. Esperado: o primeiro responde, o
   segundo abre o card.
5. Gere uma notificação com duas perguntas; depois com uma pergunta sem `recommended`; depois com um membro
   `viewer` no board. Esperado: notificação de hoje, sem botão, nos três casos.
6. Derrube a API (ou atrase mais de 8 s) e clique no botão. Esperado: o card abre. No Firefox, se a janela não
   abrir, aparece "Não deu para responder pela notificação" e tocar nela abre o card.
7. Clique no corpo da notificação (não no botão). Esperado: o card abre e nada é respondido.
8. No celular real (Android Chrome) e no Firefox, repita os passos 1 e 2, depois da publicação da política de TTL.
