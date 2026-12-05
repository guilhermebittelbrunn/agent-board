# Critérios de Aceite (Checklist)

- [ ] **Inscrever o dispositivo pela conta**
  Na aba Notificações da conta, com a API configurada, a pessoa vê o botão "Receber no celular e com a aba fechada". Ao tocar, o navegador pede permissão, registra `/sw.js` e a inscrição vai para `POST /push-subscriptions`; a lista passa a mostrar o dispositivo com o selo "Este dispositivo". Se o navegador recusar ou a inscrição falhar, aparece "Não foi possível ativar neste navegador. Tente de novo." e o botão volta a ficar habilitado. Duplo clique não cria duas inscrições: o botão fica desabilitado enquanto a mutation corre, e o id derivado do endpoint faz a segunda gravação cair no mesmo documento.

- [ ] **Lista de dispositivos sem segredo**
  `GET /push-subscriptions` devolve `publicKey` e `devices`, e cada dispositivo traz só `id`, `browser`, `os`, `deviceType` e `createdAt`. A resposta não contém `endpoint`, `p256dh`, `auth` nem `userId`, em nenhuma rota. Quando o user agent não é reconhecido, `browser`, `os` e `deviceType` vêm `null` e a lista mostra "Navegador desconhecido".

- [ ] **Remover um dispositivo**
  Remover abre uma confirmação com botão destrutivo e chama `DELETE /push-subscriptions/{id}`, que responde 204 e apaga o documento. Cancelar no diálogo não remove nada. Remover o próprio dispositivo também cancela a inscrição local, e o botão de ativar volta a aparecer. Com a lista vazia, o texto é "Nenhum dispositivo recebe avisos ainda.".

- [ ] **Ownership**
  `DELETE` de id de outra pessoa, de id inexistente ou de id inválido (com `/`, vazio) responde 404 `PUSH_SUBSCRIPTION_NOT_FOUND` e não apaga nada. A lista de uma pessoa nunca mostra dispositivo de outra, e o 404 é igual nos três casos para não revelar se o id existe.

- [ ] **Sem sessão**
  As três rotas sem sessão respondem 401, como as demais rotas da pessoa. A página da conta sem sessão redireciona para o login pelo proxy, sem renderizar a seção.

- [ ] **Validação da inscrição**
  `POST` com endpoint `http:`, com porta explícita, com host fora da lista (FCM, Mozilla, Apple, Windows) ou com mais de 2048 caracteres responde 400 `PUSH_ENDPOINT_NOT_ALLOWED`. Corpo sem `keys`, com `p256dh` que não decodifica para 65 bytes ou `auth` que não decodifica para 16 bytes responde 400 `VALIDATION_FAILED`. Campos extras são ignorados.

- [ ] **Limite de dispositivos**
  Com 10 dispositivos, inscrever um 11º responde 409 `PUSH_SUBSCRIPTION_LIMIT_REACHED`, com a mensagem traduzida na tela. Reinscrever um dos 10 continua funcionando (201), porque não aumenta a contagem.

- [ ] **Push para os três tipos, respeitando a preferência**
  Uma notificação criada de `waiting_input`, `stage_failed` ou `pr_conflict` gera push para cada dispositivo do destinatário. Com a preferência do tipo desligada a notificação não é criada e o push também não sai. `stage_finished`, `card_moved` e os demais tipos não geram push.

- [ ] **Sem push duplicado**
  Quando `emitOnce` devolve `duplicate` (replay do webhook ou do `complete_stage`), nenhum push sai. Com a aba aberta e o aviso do navegador ligado, o aviso da aba e o push do mesmo evento usam o mesmo `tag` (id da notificação), e o sistema mostra um só.

- [ ] **Toque abre o card**
  O push carrega a URL `/pt-br/boards/{boardId}/cards/{slug}`. Tocar foca uma janela do painel já aberta e navega nela; se a janela não for controlada pelo worker (a aba onde a pessoa ativou o push, antes de recarregar), `navigate()` rejeita e o worker abre uma janela nova no mesmo caminho, sem chamar `focus()` na antiga. URL de outra origem no payload é ignorada. A página do card mostra a pergunta pendente no topo.

- [ ] **Texto do push**
  Título e corpo são os mesmos do sino para o tipo (`apps.app.shared.notifications.types`), com `cardTitle`, `stageTitle`, `boardName` e `prNumber` preenchidos. `stageTitle` nulo vira "a etapa". Payload ilegível ou ausente no worker mostra o host do painel como título, sem corpo.

- [ ] **Inscrição expirada é apagada**
  Quando o serviço de push responde 404 ou 410, o documento da inscrição é apagado no mesmo envio. Inscrição gravada com outra chave VAPID não recebe envio e também é apagada. Resposta 429 ou 5xx só é registrada em log, sem apagar.

- [ ] **Envio não quebra nem atrasa quem cria a notificação**
  O envio roda depois da resposta (`after`). Erro, timeout de 5 s, redirecionamento ou serviço de push fora do ar não mudam a resposta do `complete_stage` nem do webhook e não impedem a gravação das notificações. Um dispositivo que falha não impede o envio aos outros.

- [ ] **Modo degradado sem chave VAPID**
  Sem `WEB_PUSH_VAPID_PRIVATE_KEY` (ausente ou `""`) e fora do emulador, a API sobe, o build passa, `GET` devolve `publicKey: null` e a aba Notificações fica como antes, sem a seção. `POST` responde 503 `WEB_PUSH_NOT_CONFIGURED`, nunca 500. A emissão de notificações não lê `pushSubscription`. Chave inválida tem o mesmo efeito, com um erro no log de boot.

- [ ] **iPhone fora da Tela de Início**
  No Safari do iPhone com o painel aberto como site, a seção explica que é preciso adicionar o painel à Tela de Início e abrir por lá, sem mostrar o botão. Aberto pela Tela de Início (iOS 16.4 ou superior), o botão aparece e o fluxo é o mesmo dos outros navegadores.

- [ ] **Navegador sem suporte ou permissão negada**
  Sem service worker ou sem Push API, a seção diz que o navegador não recebe avisos com o painel fechado. Com a permissão negada, diz para liberar nas configurações do site. Nos dois casos não há botão, e a lista de dispositivos continua visível para remover os outros.

- [ ] **Service worker só de push**
  `/sw.js` responde 200 sem sessão e registra apenas `push` e `notificationclick`. Não há handler de `fetch` nem cache: navegar pelo board com o worker ativo não passa requisição por ele. O worker não chama `clients.claim()`, então a aba onde foi registrado só passa a ser controlada depois de recarregar.

- [ ] **Manifesto instalável**
  `/manifest.webmanifest` responde 200 sem sessão, com `name` da marca, `display: standalone`, `start_url` em `/pt-br/boards` e ícone 192 px. As páginas do painel trazem `<link rel="manifest">`.

- [ ] **Sair da conta**
  "Sair" no menu de perfil cancela a inscrição local deste navegador antes de encerrar a sessão. Falha nesse cancelamento não impede a saída, e o menu mantém o layout anterior. O documento no servidor some no próximo envio, quando o serviço de push responde 404 ou 410.

- [ ] **Tema e responsivo**
  A seção funciona em tema claro, escuro e em 375 px de largura: botão, lista, selo e diálogo de remoção ficam legíveis e sem sobreposição. O botão "Remover" do diálogo aparece em vermelho nos dois temas.

## Roteiro de teste manual

Pré-requisitos: `pnpm emulators`, `pnpm seed` e `pnpm dev`, ou `pnpm stack:up`. Entre com `user@example.com`, conta do seed do emulador (a senha está em `apps/api/scripts/seed-emulator.mjs`). Os passos 1 a 9 funcionam em qualquer navegador; os passos 10 a 14 pedem um aparelho e um serviço de push de verdade.

1. Abra `/pt-br/account?tab=notifications`. Esperado: abaixo do botão "Salvar notificações" aparece a seção "Celular e aba fechada", com "Dispositivos inscritos".
2. No Chromium de teste, toque em "Receber no celular e com a aba fechada" sem conceder permissão. Esperado: toast "Não foi possível ativar neste navegador. Tente de novo." e o botão volta a ficar habilitado. Depois de recarregar, a seção mostra "O navegador bloqueou os avisos deste painel…" e nenhum botão.
3. Pela API, inscreva um endpoint de teste: `POST /push-subscriptions` com `https://fcm.googleapis.com/fcm/send/qa-web-push-1`, um `p256dh` de 65 bytes (ponto P-256 não comprimido, base64url) e um `auth` de 16 bytes. Esperado: 201 com `id`, `browser`, `os`, `deviceType`, `createdAt` e nenhum endpoint.
4. Recarregue a conta. Esperado: a lista mostra "Chrome no Android" (ou o rótulo do seu user agent) e "Desde <data>".
5. Toque em "Remover" e depois em "Cancelar". Esperado: o dispositivo continua na lista. Toque em "Remover" de novo e confirme. Esperado: toast "Dispositivo removido." e o texto "Nenhum dispositivo recebe avisos ainda.".
6. Repita o `POST` com `http://fcm.googleapis.com/...`, com `:8443` e com um host qualquer. Esperado: 400 `PUSH_ENDPOINT_NOT_ALLOWED` nos três. Com `p256dh` curto: 400 `VALIDATION_FAILED`.
7. Com a conta B, tente `DELETE /push-subscriptions/<id da conta A>`. Esperado: 404 `PUSH_SUBSCRIPTION_NOT_FOUND`, e o dispositivo segue na lista da conta A.
8. Alterne tema claro e escuro e reduza a janela a 375 px. Esperado: seção, lista e diálogo legíveis, sem rolagem horizontal.
9. Abra `/sw.js` e `/manifest.webmanifest` numa janela sem sessão. Esperado: 200 nos dois, e `display: standalone` no manifesto.
10. Num celular Android com Chrome, abra o painel publicado (HTTPS), toque em ativar e conceda a permissão. Esperado: o dispositivo aparece com o selo "Este dispositivo".
11. Feche a aba. Leve um card a uma etapa que faça uma pergunta (`waiting_input`). Esperado: chega um aviso do sistema com o título do card.
12. Toque no aviso. Esperado: o painel abre na página do card, com a pergunta no topo.
13. No iPhone, abra o painel no Safari e confira a instrução de Tela de Início. Adicione à Tela de Início, abra por lá, entre e ative. Esperado: o botão aparece e o aviso chega com o painel fechado.
14. Remova o dispositivo na conta e dispare outro evento. Esperado: nenhum aviso chega ao aparelho removido.
