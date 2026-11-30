# Critérios de Aceite (Checklist)

Status de cada critério depois do `/test` de 2026-11-29: ✅ verificado, ❌ falha, 🔒 não verificável sem infra
externa. O meio de prova vem entre parênteses. "Navegador" quer dizer a passada com `agent-browser` contra API e
app locais apontados para um emulador próprio; o resultado medido está no `report.md`.

- [x] **Checagem sem mudança custa no máximo 2 leituras** ✅ (rota, navegador)
  Com o cache do guard quente, `GET /boards/[id]/cards?revision=R&since=T` com `R` igual à revisão do board
  responde 200 com `data: []` e `meta.mode: "unchanged"`, lendo só o documento do board e, se houver run ativa, a
  consulta de runs ativas. Nenhuma leitura de card acontece. No teste de rota, `listByBoard`, `listChangedSince` e
  `findBySlug` somam zero chamadas e `listActiveByBoard` fica em no máximo uma. No navegador, as leituras de 15 s
  com o board parado voltaram `mode: "unchanged"` e `data` vazio.

- [x] **Card por slug sem mudança não lê o card** ✅ (rota, navegador)
  `GET /boards/[id]/cards/[slug]?revision=R` com a revisão igual responde `data: null` e `meta.unchanged: true` sem
  chamar `findBySlug`. Com revisão diferente ou sem o parâmetro, responde o card com `meta.revision`. Slug
  inexistente continua 404 `CARD_NOT_FOUND`. Na tela do card, a leitura levou `?revision=5` e trouxe o card depois
  de um `post_update`.

- [x] **Só os cards alterados quando a revisão muda** ✅ (rota, hook, navegador)
  Com revisão diferente, a resposta traz `meta.mode: "changes"`, os cards com `updatedAt` depois de `since - 60 s`
  e os slugs apagados nesse intervalo em `meta.removedSlugs`. O app junta pelo slug: substitui o que mudou,
  acrescenta o novo e tira o removido. Um card que mudou duas vezes aparece uma vez. No navegador, o `post_update`
  levou a revisão de 4 para 5 e a leitura seguinte trouxe só `search-cards`; o "Subir" de um card trouxe os dois
  cards trocados de posição; descartar um rascunho trouxe `removedSlugs: ["qa-rascunho-para-descartar"]` e o
  rascunho saiu da coluna.

- [x] **Sem cursor, board antigo ou parâmetro ausente: leitura completa** ✅ (rota, navegador)
  Sem `revision`, com board ainda sem `revision` ou sem `since`, a API devolve todos os cards vivos com
  `meta.mode: "full"` e `meta.revision`, que pode ser `null`. Com `revision: null` no cursor, o SDK não manda
  parâmetro e o app pede a lista inteira até o board ganhar revisão. `since` ou `revision` inválido responde 400
  `VALIDATION_FAILED` antes de ler card. No navegador, o board recém-criado (revisão `null` na primeira carga) fez
  uma leitura completa depois do disparo e passou a mandar `revision` e `since` dali em diante.

- [x] **Índice ausente não derruba a lista** ✅ (rota)
  Se a consulta por diferença falhar com `FAILED_PRECONDITION`, a API faz a leitura completa, responde 200 com
  `meta.mode: "full"` e registra `card_changes_index_missing`. O emulador serve a consulta sem índice, então o
  caminho só é exercitado no teste de rota. Publicar o índice composto `card` (`boardId`, `updatedAt`) em produção
  continua como pré-requisito manual de infra.

- [x] **Toda escrita em card ou ciclo sobe a revisão uma vez** ✅ (emulador, varredura, navegador)
  Disparar, promover, concluir, parar, mover, reordenar, sincronizar, aprovar, descartar, responder, atualizar PR e
  as escritas de ciclo sobem `revision` do board em 1 na mesma transação ou lote. Heartbeat, `claim` e
  `finishRun` não sobem. A suíte de emulador (`orchestratorRuns`, `cardSyncRelocate`) passou inteira, e a
  varredura `boardRevisionWriters` reprova escrita em card fora dos repositórios. No navegador, a revisão no
  documento do board subiu a cada ação (14, 15 no timeout, 17 no novo disparo, 18 na parada).

- [x] **Evento de agente atualiza a linha do tempo durante a etapa** ✅ (navegador, emulador)
  `post_update` e `attach_artifact` gravam o evento, `updatedAt` no card e a revisão numa transação. Com o card
  aberto, um `post_update` feito por fora apareceu no topo da linha do tempo na leitura seguinte, oito segundos
  depois, sem recarregar a página.

- [x] **`tick` só consulta runs com run ativa** ✅ (rota, emulador, navegador)
  Com `activeRunCount: 0`, a leitura do board não consulta a coleção `run`. Com valor maior que zero ou ausente,
  consulta e continua fechando run vencida (`timeout`) e run local não pega (`no_runner`). Contagem divergente é
  acertada numa transação. No navegador, um prazo vencido com `fake-executor expire` virou "Falhou" na primeira
  leitura da lista e o contador voltou a 0. No emulador, um `no_runner` disparado pelo `tick` com o estado real do
  board deixou o contador em 0, e a run continuou viva três minutos depois do disparo, dentro da nova janela de 4
  minutos.

- [x] **Cache de 60 s do guard** ✅ (guard, repositório)
  Duas requisições da mesma pessoa à mesma instância dentro de 60 s leem sessão, usuário e membro uma vez. Revogar a
  sessão, remover o membro, trocar o papel ou gravar o perfil (`userRepository.create`/`update`) invalida a entrada
  na instância que fez a mudança. Perfil ou membro ausente não fica em cache. A invalidação no repositório de
  usuário ganhou teste próprio nesta etapa. A outra instância continua servindo o valor antigo por até 60 s; a nota
  da revisão sobre até cerca de 120 s depois de um toque na sessão segue registrada e sem mudança.

- [x] **Runner ocioso: 2 leituras por poll e no máximo 30 polls por hora** ✅ (rota com Firestore falso, navegador)
  O `claim` sem trabalho faz duas leituras (runner e consulta) e valida o token dentro da transação. Token errado
  responde 401 `RUNNER_TOKEN_INVALID`; runner revogado, 401 `RUNNER_REVOKED`. Com um runner real ligado, os
  `POST /runner/claim` saíram a cada 30 s das 00:48:21 às 00:52:52 e depois a cada 120 s (00:54:52, 00:56:52,
  00:58:52).

- [x] **Runner ocioso continua online e pega a etapa** ✅ (navegador, emulador)
  Com poll de 120 s, o runner aparece online em "Minhas credenciais" (janela de 180 s). A tela mostrou "Online"
  para o `qa-runner` às 00:57:03 e às 00:58:52, já no ritmo de 120 s. Uma etapa local não pega fecha com
  `no_runner` só depois dos 4 minutos de espera.

- [x] **Heartbeat a cada 30 s** ✅ (runner, texto da tela)
  Durante a etapa, o runner manda heartbeat a cada 30 s (`supervisor.test.ts`), e "Minhas credenciais" diz que o
  runner consulta a cada 30 segundos e a cada 2 minutos depois de 5 minutos sem trabalho. "Parar" chegando à
  máquina em até 30 s não foi medido com um agente rodando de verdade.

- [x] **Tela pausa sem foco e depois de 5 min parada** ✅ (navegador, hook)
  Com a aba trocada por 50 s, nenhuma leitura saiu; na volta, uma leitura imediata. Com a janela sem foco por 47 s
  (`blur` com `document.hasFocus()` falso), nenhuma leitura; no `focus`, uma imediata. Sem interação, a última
  leitura saiu exatamente 4 min 47 s depois do último evento de foco e nenhuma outra nos 78 s seguintes; um
  movimento do mouse fez uma leitura na hora, ainda com `revision` e `since`. Consulta sem card vivo não lê na
  volta (teste de hook).

- [x] **Polling de 15 s** ✅ (navegador, hook)
  Cards, card, ciclos e runners consultam a cada 15 s enquanto o polling deles está ligado. No navegador, o board
  com uma etapa rodando fez leituras a 15 s (00:26:03, 00:26:19, 00:26:34, 00:26:49, 00:27:04). Seis minutos depois
  da primeira gravação do cursor, as leituras ainda levavam `revision` e `since`, então a correção do gc do cursor
  funciona no app real.

- [x] **Cota esgotada responde 503 com código** ✅ (rota) / 🔒 erro real do Firestore
  Rotas de pessoa, de board, do runner, do agente e as seis sem guard respondem 503
  `{ "error": { "code": "FIRESTORE_QUOTA_EXCEEDED" } }` sem mensagem do Firestore quando o acesso falha com
  `RESOURCE_EXHAUSTED`, e `/health` continua 200. Uma leitura que falha dentro de uma ferramenta chamada pelo MCP
  também sai como 503 HTTP, e não como erro de ferramenta (teste novo). O emulador não produz `RESOURCE_EXHAUSTED`,
  então o erro real do Firestore fica 🔒.

- [x] **Página de serviço indisponível no carregamento da página** ✅ (navegador)
  Com `/auth/me` respondendo 503 `FIRESTORE_QUOTA_EXCEEDED`, abrir `/pt-br/boards` levou a `/pt-br/unavailable`, e
  não ao login. Sem sessão, a página abre; com sessão, o proxy não manda para os boards.

- [x] **Página de serviço indisponível numa chamada do navegador** ✅ (navegador)
  Uma leitura de cards respondida com 503 `FIRESTORE_QUOTA_EXCEEDED` levou o board a
  `/pt-br/unavailable?from=%2Fpt-br%2Fboards%2Fagent-board-demo--sample-app`. Com a falha desligada, "Tentar de
  novo" voltou ao board. Um `from` externo (`https://evil.example.com/x`) caiu em `/pt-br/boards`.

- [x] **Conteúdo da página** ✅ (navegador)
  A página diz que a cota diária de leituras acabou, mostra o horário em que ela zera no fuso de quem vê e em UTC,
  diz que cards em execução podem não fechar e que os runners seguem tentando, e orienta esperar ou ativar o plano
  Blaze. Às 00:39 UTC de 30/11 mostrou "05:00 (08:00 UTC)" no fuso de São Paulo e "17:00 (08:00 UTC)" com o
  navegador em `Asia/Tokyo`. Ficou legível em light, dark e 375 px, sem rolagem horizontal.

- [x] **Outros erros não vão para a página nova** ✅ (navegador)
  Um 500 sem corpo na leitura de cards não redirecionou. Um 503 `GITHUB_UNAVAILABLE` também não, e mostrou "Não
  foi possível falar com o GitHub agora. Tente de novo em instantes." O 401 segue o login (teste de
  `requireSession`).

- [x] **Log do runner** ✅ (runner)
  Com 503 `FIRESTORE_QUOTA_EXCEEDED`, o runner escreve "cota do Firestore esgotada; nova tentativa em N s"; com outro
  erro, mantém "board fora do ar (...)". O recuo de erro vai até 120 s (`poll.test.ts`).
