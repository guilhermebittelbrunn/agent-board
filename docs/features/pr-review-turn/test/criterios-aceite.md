# Critérios de Aceite (Checklist)

Status: ✅ verificado nesta etapa, ❌ falhou, 🔒 não dá para medir sem infraestrutura externa. O meio de cada
verificação está no fim do critério: `e2e` é o app rodando no emulador, `dados` é a leitura dos documentos no
Firestore do emulador, `unit` é Vitest.

- [x] ✅ **Selo no quadro e na Lista**
  Um card em etapa com PR aberta mostra "Mudanças pedidas" quando pelo menos uma pessoa pediu mudanças e "Aprovada"
  quando há aprovação e nenhum pedido. Review só com comentário, PR sem review, PR fechada ou mergeada e card fora de
  etapa não mostram selo, e o texto do selo começa com "Review da PR:" para o leitor de tela. Meio: e2e e unit.

- [x] ✅ **Aprovada com checks em qualquer estado**
  O selo "Aprovada" continua no card quando os checks falham, ao lado do ponto vermelho ("checks falhando"), e o card
  não ganha "Sua vez" por causa da aprovação. Com checks pendentes o comportamento vem dos testes. Meio: e2e (falha e
  sucesso) e unit (pendente).

- [x] ✅ **Vez da pessoa com mudanças pedidas**
  Sem execução ativa, o card diz "Sua vez", ganha a borda de aviso e entra no filtro "Sua vez", inclusive em rascunho
  e com checks verdes. O próximo passo fala da review e serve a quem já corrigiu; conflito e checks pendentes seguem a
  mesma regra. Meio: e2e (rascunho, checks verdes) e unit (conflito, pendente, vermelho).

- [x] ✅ **Prioridades**
  Pergunta aberta, falha e etapa parada esperando a pessoa mantêm o próximo passo delas. Com checks escalados e
  mudanças pedidas, vale o texto da review, e enquanto o `/mediate` está na fila ou rodando a vez é do agente.
  Aprovação de etapa pendente está coberta só por teste. Meio: e2e, dados alterados no emulador e unit.

- [x] ✅ **Volta ao merge**
  A aprovação da mesma pessoa troca o selo e devolve "a pull request está pronta" quando os checks permitem. Se outra
  pessoa ainda pede mudanças, o selo continua "Mudanças pedidas". Meio: e2e e unit.

- [x] ✅ **Dispensa da review**
  A dispensa tira a review do cálculo, mesmo que a pessoa tenha trocado o login no GitHub, e o selo some ou passa ao
  resultado das outras pessoas. Dispensar uma review já superada não muda nada, e nenhuma dispensa gera aviso ou linha
  do tempo. Meio: e2e, dados e unit.

- [x] ✅ **Confirmação do merge**
  O diálogo mostra "@qa-writer pediu mudanças nesta PR." com uma pessoa e "@qa-writer, @qa-ana e @qa-bia pediram
  mudanças nesta PR." com três, seguido da nota de que o merge segue liberado. O botão continua ativo quando o GitHub
  aceita o merge, e sem pedido de mudanças o diálogo fica como antes. Meio: e2e e unit.

- [x] ✅ **Aviso da review**
  Aprovação e pedido de mudanças geram um aviso com autor, número da PR e título, e o clique abre o card. Todos os
  membros ativos recebem, menos quem fez a review; autor de fora do board não exclui ninguém. Comentário, dispensa e
  PR fechada não avisam. Meio: e2e e dados.

- [x] ✅ **Review de bot**
  Review de conta do tipo Bot, ou com login terminado em `[bot]`, muda o selo e entra na linha do tempo sem avisar
  ninguém. Meio: dados.

- [x] ✅ **Preferência**
  "Review na PR" aparece em Notificações, ligada para quem nunca salvou. Desligada e salva, a pessoa deixa de receber
  e os outros membros continuam recebendo. O tipo não está na lista de push e nenhum push saiu durante o percurso.
  Meio: e2e, dados e unit.

- [x] ✅ **Linha do tempo**
  Cada aprovação ou pedido de mudanças gera uma linha como "@qa-ana pediu mudanças na PR #1716.", antes da execução
  que a review disparou. Uma falha na gravação responde 503 sem avisar nem disparar o `/mediate`, e o reenvio completa.
  Meio: e2e e unit (503).

- [x] ✅ **Entrega repetida e atrasada**
  A mesma entrega em sequência ou em paralelo, e a mesma review em entregas diferentes (até cinco ao mesmo tempo), deixam
  uma linha e um aviso por membro. Uma review antiga que chega depois de outra mais nova da mesma pessoa entra na linha
  do tempo, não muda o selo e não avisa. Meio: dados, rota real e unit.

- [x] ✅ **Compatibilidade de dados**
  Review gravada sem `reviewId` aceita aprovação nova e dispensa. Preferências salvas antes desta versão recebem o tipo
  novo ligado. Meio: e2e, dados e unit.

- [ ] 🔒 **App antigo aberto com a API nova**
  Uma aba com o app anterior deve mostrar o aviso novo com o texto genérico. Medir exige duas versões publicadas lado a
  lado; o que existe é a leitura do código feita na revisão.

- [x] ✅ **Tema e tela estreita**
  A 390 px e em 1440 px, em claro e escuro, os selos do quadro e da Lista ficam inteiros, a página não rola na
  horizontal e o contraste vai de 5,05 a 8,02. Um login de 39 caracteres quebra dentro do diálogo do merge. Meio: e2e.

- [x] ✅ **Acesso de leitor**
  Membro com papel Leitor vê o selo e a linha do tempo e não vê os botões de merge. Esta feature não cria rota nem
  `error.code`, então as regras de acesso das rotas não mudaram. Meio: e2e.

- [ ] 🔒 **Entrega real do GitHub**
  O evento `Pull request review` assinado no GitHub App deve chegar com `review.id`, `submitted_at`, `user.id` e
  `user.type`. Só dá para conferir com o App instalado, em Recent Deliveries.

# Roteiro de teste manual

Preparação: `pnpm emulators`, `pnpm seed`, defina o mesmo `GITHUB_WEBHOOK_SECRET` no terminal da API e no do script
(ver `docs/SETUP.md`, "Eventos da PR no emulador") e suba com `pnpm dev`. Entre pelo botão do GitHub como `qa-admin`,
crie o board `agent-board-demo/sample-app`, sincronize o backlog e mova "Busca por texto nos cards" para Análise. O
executor de teste leva o card até Aguardando PR. Marque a PR como pronta para review.

Nos passos abaixo, `wh` é
`pnpm --filter api github-webhook agent-board-demo--sample-app search-cards`. Recarregue a tela depois de cada evento:
um board sem execução ativa não busca dados sozinho.

| # | Entrada | Resultado esperado |
|---|---------|--------------------|
| 1 | `wh checks-success` | Card com "Sua vez" e "a pull request está pronta. Revise e faça o merge." |
| 2 | `wh review-changes --login qa-writer --review-id 900` | Selo "Mudanças pedidas"; "Rodando" enquanto o `/mediate` executa; depois "Sua vez" com o texto da review |
| 3 | Filtro Vez, "Sua vez" | O card aparece; some enquanto há execução |
| 4 | Abrir "Fazer merge" e cancelar | "@qa-writer pediu mudanças nesta PR." e botão ativo |
| 5 | `wh review-changes --login qa-ana` e abrir o diálogo | Os dois logins e "pediram mudanças" |
| 6 | `wh review-approved --login qa-writer` e `wh review-approved --login qa-ana` | Selo "Aprovada"; o próximo passo volta ao merge |
| 7 | `wh checks-failure --app ci-x` | "Aprovada" com "checks falhando", sem sugestão de merge |
| 8 | `wh review-dismissed --login qa-ana` e `wh review-dismissed --login qa-writer` | O selo some |
| 9 | `wh review-changes --login qa-ana --review-id 910` duas vezes | Uma linha nova na linha do tempo e um aviso por membro |
| 10 | `wh review-approved --login qa-lint --bot` | Linha do tempo registra; nenhum aviso |
| 11 | Desligar "Review na PR" em Minha conta, Notificações, salvar e repetir o passo 2 com outro `--review-id` | Nenhum aviso para essa pessoa |
| 12 | Passos 2 e 4 a 390 px, em claro e escuro | Selos inteiros e diálogo dentro da tela |
