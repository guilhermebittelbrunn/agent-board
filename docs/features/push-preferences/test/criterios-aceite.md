# Critérios de Aceite (Checklist)

Status: ✅ passou, ❌ falhou, 🔒 não verificado. O meio aparece no fim de cada item: `unit` (Vitest), `browser` (percorrido com
`agent-browser` na pilha local) ou `API` (chamada direta à API local).

- [x] ✅ **Duas chaves por tipo**
  Com um dispositivo na conta e push no servidor, cada um dos 13 tipos mostra "No app" e "No celular ou navegador". O
  nome acessível de cada interruptor diz o tipo e a coluna, então o leitor de tela distingue os 26. (browser)

- [x] ✅ **O push depende do app e guarda a escolha**
  Com "No app" desligado, a chave do push fica desabilitada e nenhum push daquele tipo sai. Religar "No app", na mesma
  visita ou depois de salvar e recarregar, devolve a chave do push ao valor anterior. (browser, unit)

- [x] ✅ **Padrões para conta nova**
  Sem nada gravado, o push vem ligado em Agente com perguntas, Etapa falhou, PR em conflito e Ciclo encerrado, e
  desligado nos outros nove. `GET /account` devolve os 13 valores em `notifications.push`. (API, unit)

- [x] ✅ **Padrões para conta que já salvou a aba**
  Um documento com todas as chaves do sino e sem `push` recebe os mesmos padrões, sem script. Quem tinha
  `cycle_finished: false` continua sem o aviso no sino e sem push de fim de ciclo. (API sobre documento antigo gravado
  no emulador, unit)

- [x] ✅ **Sino ligado e push desligado**
  Com "PR aberta" ligada no app e desligada no push, a abertura de uma PR grava a notificação e não envia nada. Outro
  membro do mesmo board com o push ligado recebe o dele. (envio no emulador, unit para o segundo membro)

- [x] ✅ **Texto igual ao do sino nos 13 tipos**
  Para cada tipo, título e corpo do push são os que o sino mostra. Ciclo e descoberta que falham usam o texto de falha,
  a agenda desligada por perda de papel cita o login do dono, e nenhum marcador como `{runnerName}` aparece. A pergunta
  com recomendação continua com a pergunta no corpo. (unit)

- [x] ✅ **Link igual ao do sino nos 13 tipos**
  O endereço do push é o do sino: card para os tipos de tarefa e para runner fora do ar, `cycles/<id>` para fim de
  ciclo, `discoveries/<id>` para descoberta e `settings` para agenda que não começou. (unit)

- [x] ✅ **Silêncio que vira a noite**
  Com silêncio das 22:00 às 07:00, um aviso dentro do intervalo aparece no sino e não gera push. O minuto do início
  está dentro e o minuto do fim está fora. O push filtrado não é enfileirado. (unit nos limites; envio no emulador às
  04:41 em `America/Sao_Paulo`)

- [x] ✅ **Silêncio no mesmo dia**
  Com 13:00 às 14:00, o push não sai entre 13:00 e 13:59 e sai fora dele. (unit; envio no emulador confirmou a saída
  fora do intervalo)

- [x] ✅ **Fuso e horário de verão**
  O mesmo instante é avaliado no fuso de cada pessoa, e um membro em silêncio não cala outro. Na virada do horário de
  verão vale o relógio local, inclusive na hora repetida. (unit)

- [x] ✅ **Fuso gravado que o servidor não conhece**
  O push sai, o log traz `[push] quiet-hours-invalid reason=RangeError` e a notificação é gravada normalmente. (envio no
  emulador com `Nowhere/Zone`, unit)

- [x] ✅ **Início igual ao fim**
  O formulário mostra "O fim precisa ser diferente do início." no campo Fim e não envia. Mudar só o Início tira a
  mensagem. Um `PUT /account` com os dois iguais responde `400 VALIDATION_FAILED` sem gravar. (browser, unit)

- [x] ✅ **Valores inválidos na API**
  `push` com tipo desconhecido ou valor não booleano, `quietHours` sem um dos quatro campos, `24:00`, `7:00`, fuso vazio
  ou inexistente respondem `400 VALIDATION_FAILED`. Sem credencial, `401 AUTH_INVALID_TOKEN`. Perfil que sumiu responde
  `404 USERS_NOT_FOUND` sem gravar. (unit)

- [x] ✅ **Só o próprio perfil é alterado**
  `PUT /account` grava no perfil da sessão e não aceita id nem campo de identidade no corpo. A rota não tem recurso por
  id, então não há caminho para alterar a preferência de outra pessoa. (unit)

- [x] ✅ **Salvar uma parte não apaga a outra**
  Um `PUT` só com `push.pr_opened` mantém as outras chaves, o sino, o silêncio, o tema e o idioma. Um save de chave do
  sino logo depois de ligar o silêncio mantém o silêncio, mesmo quando o perfil do guard está velho. (browser, unit)

- [x] ✅ **Fuso preenchido e preservado**
  Na primeira vez, o fuso vem com o do navegador (`America/Sao_Paulo`). Depois de salvar `Europe/Lisbon`, a tela mostra
  Lisboa num navegador em São Paulo, e salvar outra chave não troca o fuso. (browser)

- [x] ✅ **Desligar o silêncio**
  Desligar com um campo de horário vazio salva sem erro e mantém os horários gravados. (browser, unit)

- [x] ✅ **Conta sem dispositivo**
  No lugar das chaves de push aparece a explicação, com o link "Ir para a ativação". Ao ativar o primeiro dispositivo,
  as chaves aparecem sem recarregar e a edição não salva continua na tela. (browser, unit)

- [x] ✅ **Este navegador não inscrito, mas a conta tem dispositivo**
  As chaves de push aparecem e funcionam, e a seção de dispositivos oferece ativar este navegador. (browser)

- [x] ✅ **Servidor sem push**
  Com a chave VAPID inválida, somem a coluna, o silêncio, a seção de dispositivos e a frase sobre o silêncio no aviso do
  navegador. Salvar uma chave do sino não altera `push` nem `quietHours`, e um `PUT` com `push` ainda é aceito.
  (browser, API)

- [x] ✅ **Falha ao carregar os dispositivos**
  A coluna e o silêncio não aparecem, a seção de dispositivos mostra "Um erro inesperado aconteceu" e salvar o sino não
  altera `push` nem `quietHours`. (browser com a requisição abortada)

- [x] ✅ **Leituras do Firestore**
  Com todos os destinatários em silêncio ou com o push desligado, a consulta de `pushSubscription` não acontece e nenhum
  `pushReplyToken` é criado. (unit)

- [x] ✅ **Cópias que não se confundem**
  "No celular ou navegador" diz que chega com o painel fechado. "Aviso do navegador" diz que depende do painel aberto e
  não segue o silêncio. O texto de Celular e aba fechada não cita mais três tipos. (browser)

- [x] ✅ **Clique repetido**
  Durante o salvamento o botão fica desabilitado e um segundo clique não envia outro `PUT`. (browser)

- [x] ✅ **Tema e tela estreita**
  Em claro e escuro, as chaves desabilitadas (opacidade 0,5) se distinguem das ativas. Em 390 px não há rolagem
  horizontal, as duas colunas cabem e os nomes longos quebram a 29 px da chave. (browser)

- [x] ✅ **Teclado e área de toque**
  O seletor de fuso abre, filtra e escolhe sem mouse. A área de toque de cada chave mede 54 × 40 px e não invade a chave
  vizinha. (browser)

- [ ] 🔒 **Aviso num aparelho real**
  O push chega a um celular com o painel fechado, mostra título e corpo e o toque abre o endereço certo. Depende de um
  dispositivo inscrito num serviço de push de verdade, que o ambiente local não tem. (não verificado)

## Roteiro de teste manual

Preparação: `pnpm emulators`, `pnpm seed`, `pnpm dev`. Entre com uma conta do seed e abra
`/pt-br/account?tab=notifications`. Para os envios é preciso um board importado (login do GitHub pelo emulador).

| # | Ação | Esperado |
|---|------|----------|
| 1 | Abrir a aba sem dispositivo inscrito | Uma coluna "No app", a explicação com "Ir para a ativação" e a seção Horário de silêncio |
| 2 | Clicar em "Ir para a ativação" | A página rola até "Celular e aba fechada"; a URL mantém `tab=notifications` |
| 3 | Clicar em "Receber no celular e com a aba fechada" | A coluna "No celular ou navegador" aparece sem recarregar |
| 4 | Desligar "No app" de Etapa falhou | A chave de push da linha fica desabilitada e continua marcada |
| 5 | Religar "No app" | A chave de push volta a ficar habilitada e marcada |
| 6 | Ligar "Silenciar em um horário" | Início 22:00, Fim 07:00 e o fuso do navegador |
| 7 | Fim = 22:00 e Salvar | "O fim precisa ser diferente do início." no Fim; nada é enviado |
| 8 | Mudar só o Início para 21:00 | A mensagem some |
| 9 | Fim = 07:00, Salvar, recarregar | Os valores continuam |
| 10 | Desligar o silêncio com o Início vazio e Salvar | Salva sem erro; ao religar, volta o último horário salvo |
| 11 | Silêncio cobrindo a hora atual e provocar uma pergunta do agente | Aviso no sino; o log da API não traz `[push] sent` |
| 12 | Silêncio fora da hora atual e provocar outra | O log traz `[push] sent` |
| 13 | "PR aberta" ligada no app, desligada no push, e levar um card até a PR | Aviso no sino, sem `[push] sent` |
| 14 | Subir a API com `WEB_PUSH_VAPID_PRIVATE_KEY` inválida | Sem coluna, sem silêncio e sem seção de dispositivos |
