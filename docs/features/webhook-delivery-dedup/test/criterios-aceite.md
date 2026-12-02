# Critérios de Aceite (Checklist)

Escopo: `POST /github/webhook`, ramo de eventos de pull request (`pull_request`, `pull_request_review`,
`issue_comment`, `check_suite`). A rota não tem sessão nem papel no board: a credencial é a assinatura HMAC
do corpo. Não há tela, tema nem viewport envolvidos.

- [ ] **Entrega repetida não reprocessa**
  Um `issue_comment` processado com efeito (`handled: true`) grava o id do header `x-github-delivery` na
  coleção `webhookDelivery`. Uma segunda entrega com o mesmo id responde `200 { data: { handled: false,
  repeated: true } }`, não chama o handler de PR, não dispara um segundo `/mediate`, não acrescenta evento à
  linha do tempo do card e escreve uma linha `[github] webhook-delivery-repeated event=<evento>
  delivery=<id>` no log.

- [ ] **Documento da entrega com expiração de 7 dias**
  O documento `webhookDelivery/<id>` guarda `event`, `createdAt` e `updatedAt` iguais ao instante do
  processamento, `deletedAt: null` e `expiresAt` sete dias depois, gravado como `Timestamp` (o tipo que a
  política de TTL do Firestore exige). Nada de corpo, assinatura ou segredo vai para o documento.

- [ ] **Segunda gravação do mesmo id não sobrescreve**
  Quando duas gravações do mesmo id chegam ao Firestore, `create()` recusa a segunda com `ALREADY_EXISTS`
  (código 6) e o repositório devolve `"duplicate"` sem lançar. O documento continua com o `event`, o
  `createdAt` e o `expiresAt` da primeira gravação. Com duas gravações simultâneas, exatamente uma devolve
  `"created"`.

- [ ] **Entrega que falhou continua reenviável**
  Se o processamento responde 503 (`GITHUB_WEBHOOK_PROCESSING_FAILED` ou `FIRESTORE_QUOTA_EXCEEDED`) ou
  400 (`GITHUB_WEBHOOK_PAYLOAD_INVALID`), o id não é gravado. A reentrega com o mesmo id processa
  normalmente, como se fosse a primeira.

- [ ] **Entrega sem efeito não é gravada**
  Quando o handler devolve `handled: false` (board ou card não encontrado, ação ignorada, comentário de
  issue), nada vai para `webhookDelivery`. Uma repetição processa de novo e continua sem efeito.

- [ ] **Falha ao gravar o id não muda a resposta**
  Se `markProcessed` lança depois de um processamento com efeito, a rota responde `200 { data: { handled:
  true } }` e registra `webhook-delivery-record-failed`. O trabalho já foi feito; um 5xx faria o GitHub
  mostrar falha de algo que deu certo.

- [ ] **Falha na checagem responde 503 sem processar**
  Se a leitura de deduplicação falha com erro que não é de cota, a rota responde
  `503 GITHUB_WEBHOOK_PROCESSING_FAILED`, não chama o handler e registra `webhook-delivery-check-failed`.
  Com erro de cota (gRPC 8), a resposta é `503 FIRESTORE_QUOTA_EXCEEDED`. Nunca 500. Os dois códigos já têm
  entrada em `apiErrors`.

- [ ] **Sem header de entrega, comportamento anterior**
  Sem `x-github-delivery`, ou com valor que não serve de id de documento (`a/b`, `""`, `__reserved__`), a
  rota processa como antes e não lê nem grava na coleção. Duas chamadas iguais nesse caso processam as duas
  vezes.

- [ ] **Id novo a cada chamada processa sempre**
  Duas entregas com ids diferentes para o mesmo comentário (o que o script de dev faz sem `--delivery`)
  são processadas as duas vezes. Com a run do primeiro `/mediate` ainda ativa, a segunda marca
  `pullRequest.unhandledCommentAt` no card, como antes desta mudança.

- [ ] **Assinatura inválida não toca a coleção**
  Uma chamada com assinatura ausente ou errada responde 401 como antes e não lê nem grava em
  `webhookDelivery`, então um anônimo não consegue envenenar a coleção com ids.

- [ ] **Eventos fora do ramo de PR não são deduplicados**
  `member`, `installation_repositories` e `ping` seguem o caminho de antes e não passam pela coleção.

- [ ] **Limite conhecido: entregas iguais simultâneas**
  Duas entregas com o mesmo id que chegam juntas passam ambas pela checagem (ler antes, gravar depois). As
  duas respondem `200 { handled: true }`; a primeira dispara o `/mediate` e a segunda marca
  `unhandledCommentAt`, o que agenda um segundo `/mediate` quando a primeira run terminar, se o limite por
  hora deixar. Não surgem duas runs em paralelo. O corte da spec aceita esse limite; fechar exige reservar o
  id antes de processar, em outra spec.

- [ ] **Reentrega real pelo GitHub e expiração em produção**
  O botão "Redeliver" do GitHub App reenvia com o mesmo `x-github-delivery` e recebe o 200 `repeated: true`.
  Em produção, a política de TTL de `webhookDelivery.expiresAt` precisa estar ativa (item em
  `docs/PRE-PRODUCTION.md`); o Firestore costuma apagar o documento vencido em até 24 horas, sem prazo
  garantido.
