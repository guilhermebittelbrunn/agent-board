# Critérios de Aceite (Checklist)

Status: ✅ medido e correto, ❌ falhou, 🔒 não dá para verificar sem infra externa. Os detalhes de cada medição
estão em `report.md`. "e2e" quer dizer app, API e emuladores de pé, com o `fetch` da API interceptado para
`discord.com`.

- [x] ✅ **Só quem configura o board vê e usa a seção** (e2e, rota)
  O item "Discord" aparece no menu da Configuração para `owner` e some para `maintainer`. As quatro rotas
  respondem 403 `BOARD_ROLE_INSUFFICIENT` para `maintainer`, `operator` e `viewer`, mesmo chamadas direto.
  Abrir `?section=chat` sem permissão mostra "Arquivo do board" e não consulta o webhook.

- [x] ✅ **Cadastro com os cinco avisos padrão** (e2e, componente)
  Sem webhook, o campo da URL aparece vazio e vêm ligados "Agente com perguntas", "Etapa falhou", "PR em
  conflito", "PR aberta" e "PR mergeada". Os outros sete tipos aparecem desligados e `runner_offline` não
  aparece. Salvar mostra "Webhook do Discord salvo." e a seção passa a dizer que há um webhook configurado.

- [x] ✅ **A URL nunca volta** (e2e, rota)
  As respostas de `GET` e `PUT` e o `GET` do board não trazem a URL nem parte dela. O documento
  `chatWebhook/<boardId>` guarda só `sealed`, começando em `v1.`. Depois de salvar, o campo fica vazio,
  também quando a pessoa trocou só a URL.

- [x] ✅ **URL fora do Discord é recusada** (e2e, contrato)
  `PUT` com outro host, `http:`, porta, usuário na URL, query, fragmento, host parecido
  (`discord.com.exemplo.com`) ou caminho a mais responde 422 `CHAT_WEBHOOK_URL_INVALID`. O formulário mostra
  "Use a URL de um webhook do Discord, sem nada depois do token." no campo antes de chamar a API.

- [x] ✅ **Trocar os avisos sem colar a URL de novo** (e2e, rota)
  Com webhook salvo, mudar um switch e salvar com a URL em branco mantém o webhook. Sem webhook salvo, `PUT`
  sem `url` responde 422 `CHAT_WEBHOOK_URL_REQUIRED`. Salvar sem nenhum aviso marcado mostra "Marque ao menos
  um aviso." na tela e responde 400 `VALIDATION_FAILED` na API, assim como `runner_offline`, um tipo
  desconhecido e um corpo quebrado.

- [x] ✅ **Um aviso marcado gera uma mensagem** (e2e, unit)
  `waiting_input`, `stage_failed`, `pr_opened`, `pr_conflict` e `pr_merged` geraram uma mensagem cada, com
  título, texto com o título do card e o nome do board, e o link absoluto do card. Um tipo desmarcado não gera
  mensagem nem registro em `chatWebhookDelivery` (`chatNotices.test.ts`). O aviso das pessoas continua sendo
  gravado.

- [x] ✅ **Avisos sem card apontam para o lugar certo** (unit)
  Ciclo encerrado leva a `/cycles/<id>`, descoberta concluída a `/discoveries/<id>` e agenda que falhou a
  `/settings`. As variantes de falha usam o texto próprio. Nenhuma mensagem sai com `{chave}` sem preencher, e
  sem `NEXT_PUBLIC_APP_URL` ela sai sem a linha do link. Esses três tipos não foram produzidos com a app no ar.

- [x] ✅ **O mesmo aviso não se repete** (e2e, emulador, unit)
  Reenviar o webhook de merge com o mesmo `delivery` e com um novo não gerou segunda mensagem. Dois `markSent`
  simultâneos dão um `created` e um `duplicate`. Um envio que falhou também não se repete.

- [x] ✅ **Ninguém é mencionado no corpo enviado** (e2e, unit)
  Um card com `@everyone`, `@here` e um link em markdown no título gerou `allowed_mentions: { parse: [] }`, a
  menção quebrada com um caractere invisível e os colchetes e parênteses do link escapados. O sino continua
  mostrando o título original.

- [ ] 🔒 **Efeito no Discord real**
  Falta um webhook de verdade para confirmar que o Discord aceita a URL e o `?wait=true`, respeita
  `allowed_mentions`, renderiza o negrito e o escape como esperado e aceita o tamanho máximo da mensagem. A
  URL solta no título continua clicável, decisão registrada na revisão.

- [x] ✅ **Falha do Discord não atinge mais nada** (e2e, unit)
  Com 404, 429, 302, erro de rede e resposta que não chega, a etapa foi disparada e terminou, o contador de
  avisos da pessoa subiu e o motivo ficou em `lastError`. No caso sem resposta, o envio foi abortado aos
  5001 ms e o webhook do GitHub respondeu 200 em 102 ms. O log traz board, tipo, motivo e status, sem a URL.

- [x] ✅ **Enviar teste mostra o resultado na hora** (e2e, componente)
  O botão aparece só com webhook salvo. Aceito mostra "O Discord aceitou a mensagem de teste."; recusado mostra
  "A mensagem de teste não chegou. Veja o erro nesta seção." e atualiza o último erro. Durante um envio lento,
  "Enviar teste", "Remover webhook" e "Salvar" ficam desabilitados, um clique duplo gera um envio e a URL
  digitada continua no campo. O teste não entra na atividade.

- [x] ✅ **Último erro com data e código** (e2e, componente)
  Depois de um 404 a seção mostra "O Discord respondeu HTTP 404 em <data>.", também após recarregar. Sem
  resposta HTTP, mostra o motivo. Um envio aceito limpa o erro, e trocar a URL também. URL que não abre com a
  chave grava `secret_unreadable` sem enviar nada.

- [x] ✅ **Aviso de privacidade antes de salvar** (e2e)
  "O nome do board e o título dos cards vão para o canal. Quem lê o canal lê os dois." aparece acima de
  "Salvar", no cadastro e na edição, sem abrir dica nem diálogo.

- [x] ✅ **Remover para o envio** (e2e, rota)
  "Remover webhook" pede confirmação. Confirmado, o documento fica com `sealed: null`, a seção volta a "Nenhum
  webhook configurado." e um `waiting_input` novo não envia nada. `DELETE` e teste sem webhook respondem 404
  `CHAT_WEBHOOK_NOT_FOUND`.

- [x] ✅ **A atividade do board registra a mudança** (e2e, rota)
  Configurar, trocar a URL, mudar os avisos e remover geraram cada um uma linha com o login de quem fez, sem a
  URL. Salvar sem mudar nada não gera linha (o botão fica desabilitado, e a rota tem teste).

- [x] ✅ **Sem a chave de cifra, a seção degrada** (e2e)
  Com `CREDENTIALS_ENCRYPTION_KEY=invalida` a API sobe, a seção diz que o recurso está desligado e, com um
  webhook já salvo, mantém só "Remover webhook". `PUT` com `url` e o teste respondem 503
  `CHAT_WEBHOOK_ENCRYPTION_NOT_CONFIGURED`; `PUT` só de avisos responde 200 e `DELETE` 204.

- [x] ✅ **Tela correta nos dois temas e em 390 px** (e2e)
  Sem webhook, configurado, com último erro e sem chave aparecem sem corte, e em 390 px a largura de rolagem
  é 390. Os switches têm rótulo, o grupo tem legenda, e o foco volta para "Remover webhook" ao cancelar ou
  apertar Esc e vai para a linha de status ao confirmar. O carregando e o erro de leitura foram conferidos só
  em teste de componente.

## Roteiro de teste manual

Pré-requisitos: `pnpm stack:up`, entrar com GitHub pelo emulador, importar `agent-board-demo/sample-app`.
Para o envio aceito ou recusado sem um canal real, a API precisa de um interceptador de `fetch` carregado por
`NODE_OPTIONS`. Com um canal de teste seu, pule o interceptador.

| # | Ação | Resultado esperado |
|---|------|--------------------|
| 1 | Configuração do board, menu "Discord" | "Nenhum webhook configurado.", campo vazio, cinco switches ligados, aviso de privacidade |
| 2 | "Salvar" com o campo vazio | Erro no campo, nenhuma requisição |
| 3 | Colar `https://exemplo.com/api/webhooks/1/abc` e salvar | "Use a URL de um webhook do Discord, sem nada depois do token." |
| 4 | Desligar todos os switches e salvar | "Marque ao menos um aviso." |
| 5 | Colar a URL do webhook e salvar | Toast de sucesso, campo vazio, botões "Enviar teste" e "Remover webhook" |
| 6 | "Enviar teste" com o webhook válido | Toast de aceito e, num canal real, a mensagem "Teste do board" com o link |
| 7 | Apagar o webhook no Discord e testar de novo | Toast de recusa e alerta com "HTTP 404" e a data |
| 8 | Deixar um card esperando resposta | Uma mensagem no canal, com o título do card e o link que abre o card |
| 9 | Reenviar o mesmo evento de PR | Nenhuma mensagem nova |
| 10 | Mudar um switch, URL em branco, salvar | Salvo; a atividade mostra "mudou os avisos" |
| 11 | "Remover webhook", Esc | Diálogo fecha e o foco volta ao botão |
| 12 | "Remover webhook", "Remover" | "Nenhum webhook configurado.", sem novas mensagens, linha na atividade |
| 13 | Entrar como `maintainer` | Sem o item "Discord"; `GET /boards/<id>/chat-webhook` responde 403 |
| 14 | Repetir 1, 5 e 7 em tema claro e em 390 px | Sem rolagem horizontal nem texto cortado |
