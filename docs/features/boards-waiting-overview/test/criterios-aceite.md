# Critérios de Aceite (Checklist)

- [x] **Contagens por board na tela Meus boards**
  Com um card em `waiting_input` no board A e dois em `failed` no board B, Meus boards mostra "1 aguardando você" no cartão de A e "2 com falha" no de B, sem abrir nenhum board. As contagens chegam por uma única chamada `GET /boards/waiting` para todos os boards da pessoa. Se a pessoa não tiver nenhum board, a lista vazia continua mostrando o primeiro acesso e nenhum selo.

- [x] **Zero não aparece**
  Board sem card parado mostra o cartão como antes, sem linha de selos. Um balde com 0 some mesmo quando os outros têm número: o board com 1 card esperando e 1 com falha não mostra "0 em Aguardando PR". Cards em `running` ou `queued` não entram em nenhum balde.

- [x] **Aguardando PR conta o card parado na etapa da PR**
  Card na etapa com `pullRequest` no `board.yml`, `lane: "stage"` e `state: "idle"` conta em "N em <coluna>", onde a coluna é o `column` da etapa. Card nessa etapa em `queued` ou `running` não conta. Board cuja configuração não tem etapa de PR não mostra esse selo, mesmo com cards na etapa.

- [x] **Um card conta em um balde só**
  Card na etapa da PR com `state: "failed"` conta só em "com falha", e com `waiting_input` conta só em "aguardando você". Nenhum selo de PR é gerado por ele. A soma dos três números nunca passa do número de cards parados do board.

- [x] **Card apagado, movido ou descartado não conta**
  Card com `deletedAt` preenchido não entra em nenhuma contagem. Card movido para Tarefas, Concluído ou Descartados volta a `idle` e sai das contagens, porque só `idle` na etapa da PR conta e essas colunas não são a etapa da PR.

- [x] **Só boards em que a pessoa é membro com acesso**
  A resposta traz só boards de membros ativos da pessoa, com papel efetivo gravado diferente de `null`. Membro com `githubRole: "none"` aparece na listagem sem selos e sem esqueleto de carregamento. Membro removido ou convite pendente fica fora, e perfil sem identidade do GitHub recebe lista vazia sem nenhuma leitura de card.

- [ ] **Sem sessão, sem dados**
  `GET /boards/waiting` sem token responde 401 com `AUTH_INVALID_TOKEN`. Sessão sem perfil responde 403 com `AUTH_PROFILE_NOT_FOUND`, e cota esgotada do Firestore responde 503 com `FIRESTORE_QUOTA_EXCEEDED`. A rota não aceita id nem body vindo do cliente. Os dois últimos códigos vêm do guard compartilhado e não têm teste próprio nesta rota.

- [x] **Leitura ao abrir e ao voltar para a aba, sem polling**
  As contagens são lidas na montagem da página e quando a aba volta a ter foco. Com a aba aberta e parada por 2 minutos, nenhuma requisição a `/boards/waiting` se repete sozinha. Depois de o card sair do estado parado, voltar à aba ou voltar do board por navegação refaz a leitura e o selo some ou aparece conforme o estado atual.

- [x] **Estado de carregando**
  Na primeira leitura, os boards com acesso mostram um esqueleto no lugar dos selos e o board sem acesso não mostra esqueleto. Nas releituras o React Query mantém os números anteriores até a resposta nova chegar, sem voltar ao esqueleto. A troca do esqueleto pelos selos não deixa a área em branco no meio.

- [x] **Erro nas contagens não quebra a tela**
  Se `/boards/waiting` falhar, os cartões aparecem como antes, sem selos, sem esqueleto preso e sem mensagem de erro. A listagem de boards segue funcionando e não há toast.

- [x] **Clique abre o board**
  Clicar no cartão ou em qualquer selo abre `/boards/<id>`. O selo fica dentro do link do cartão, e não existe link aninhado nem botão extra.

- [x] **Texto acessível com singular e plural**
  O nome acessível do link do cartão inclui "1 card esperando resposta", "2 cards com falha" e "2 cards em Aguardando PR", com singular quando a contagem é 1. O texto curto visível fica com `aria-hidden` para o leitor de tela não ler duas vezes. O nome da coluna da PR no texto acessível vai por extenso, mesmo quando o visível é truncado.

- [x] **Nome de coluna longo não estoura o cartão**
  Uma coluna da PR com cerca de 50 caracteres cabe a 1280 px e é truncada com reticências a 390 px, sempre dentro do cartão e sem barra de rolagem horizontal. O texto completo continua no leitor de tela.

- [x] **Tema claro e escuro**
  Em light e dark, os selos `warning`, `destructive` e `neutral` têm contraste mínimo de 4,5:1 no texto. A cor do selo não é o único sinal: cada um tem texto próprio, e o de aguardando tem ponto e o de PR tem ícone.

- [x] **Tela mobile (390 px)**
  Os selos quebram linha dentro do cartão e a página não ganha rolagem horizontal. A grade passa para uma coluna e os três selos de um board continuam legíveis.

## Roteiro de teste manual

Preparação: `pnpm stack:up` (ou `pnpm emulators` + `pnpm seed` + `pnpm dev`), entrar com a conta do emulador (`user@example.com`, senha do seed em `docs/SETUP.md`) e gravar no Firestore do emulador a identidade `github` no perfil, seis boards, um membro por board e os cards abaixo.

1. Entre em `/pt-br/boards`. Esperado: o board com 1 card `waiting_input` mostra "1 aguardando você" (ponto âmbar); o board com 2 cards `failed` mostra "2 com falha" (vermelho); o board sem card parado mostra só nome, repositório e rodapé.
2. No board com 2 cards em Aguardando PR (`idle`) e 1 card `failed` na mesma etapa, confira "1 com falha" e "2 em Aguardando PR" com ícone de PR, sem "3 em Aguardando PR".
3. No board com `githubRole: "none"` e um card `waiting_input`, confira que o cartão não mostra selo nem esqueleto.
4. Abra o inspetor de acessibilidade no cartão do board com falhas: o nome do link contém "2 cards com falha" e "1 card esperando resposta" quando for o caso, sem repetir o texto curto.
5. Deixe a aba parada por 2 minutos com a aba de rede aberta. Esperado: nenhum novo `GET /boards/waiting`.
6. Grave `state: "queued"` no card do board que aparecia como esperando. Troque de aba e volte: surge um `GET /boards/waiting` e o selo some. Grave `waiting_input` de novo, abra o board e volte pelo histórico: o selo volta.
7. Clique no texto do selo: abre `/pt-br/boards/<id>`.
8. Bloqueie `**/boards/waiting` na rede e recarregue. Esperado: cartões sem selos, sem esqueleto preso, sem toast.
9. Repita os passos 1 e 2 em tema claro e escuro e com a janela em 390 px. No board com coluna da PR de uns 50 caracteres, o selo termina com reticências dentro do cartão.
10. Recarregue com o cache limpo e observe a primeira leitura: esqueleto nos cartões com acesso, depois os selos.
