# Critérios de Aceite (Checklist)

Status de cada item no `test/report.md`. A marca aqui indica o que o `/test` mediu: `[x]` passou, `[ ]` não verificado.

- [x] **Lista de runners abre direto nos runners quando há algum online**
  Com ao menos um runner online, o popover da barra superior não mostra "Seus runners" nem a explicação, e a
  lista começa no primeiro runner. Vale para runner parado e para runner rodando.

- [x] **Título e explicação continuam sem runner ou com todos offline**
  Sem nenhum runner cadastrado, aparecem título, explicação e "Você ainda não registrou nenhum runner.". Com
  runners cadastrados e todos offline, aparecem título, explicação, os runners, o comando de iniciar e o link
  "Abrir Minhas credenciais" dentro de um board.

- [x] **Sem linha de versão**
  Nenhum runner mostra "Versão <hash>" nem "Versão antiga, sem relatório de versão", tenha `version`
  preenchido ou `null`. O aviso "Desatualizado: não pega descobertas de tarefas" e o comando de atualizar
  continuam para runner sem `discovery` em `kinds`.

- [x] **Selo de board para runner rodando**
  Runner online com execução mostra, abaixo do selo "Online", um selo com o nome do board vindo de
  `currentRuns[].boardName`. A linha "Rodando <slug> · <etapa>" com o link continua igual.

- [x] **Um selo por board distinto**
  Runner com duas execuções em boards diferentes mostra dois selos, na ordem das execuções. Duas execuções no
  mesmo board geram um selo só. Execução com `boardName: null` não gera selo e a linha "Rodando" fica.

- [x] **Largura e corte do selo de board**
  Cada selo de board tem a mesma largura do selo de status (96 px). Nome mais longo é cortado com reticências;
  o nome inteiro está no `title` e no nome acessível ("No board <nome>"). Conferido em claro, escuro e mobile.

- [x] **Runner parado ou offline sem selo**
  Runner online sem execução e runner offline não mostram selo de board, mesmo que o offline ainda tenha
  `currentRuns`.

- [x] **API preenche o nome do board com uma leitura em lote**
  `GET /runners` chama `boardRepository.listByIds` uma vez, só com os boards das execuções ativas; sem
  execução ativa, nenhum board é lido. O formato continua `{ data: RunnerDTO[] }`, só com runners da pessoa e
  sem token nem `userId`.

- [x] **Descartar uma tarefa da linha**
  Em "Status fora do fluxo", no kanban e na Lista, cada linha descartável tem o botão "Descartar" (nome
  acessível "Descartar <título>"). O clique abre "Descartar <título>" com o motivo "Status <status> fora do
  fluxo do board". Confirmado, o card vai para Descartados.

- [x] **Motivo editável e obrigatório**
  O texto pode ser alterado e o motivo gravado é o do campo. Texto vazio ou só espaços mostra "Escreva o
  motivo." e nada é enviado.

- [x] **Descartar todas**
  O título do grupo tem "Descartar todas" (nome acessível "Descartar todas as tarefas com status fora do
  fluxo (<n>)"). O diálogo abre como "Descartar <n> tarefas" com o motivo "Status fora do fluxo do board",
  editável. Confirmado, todas vão para Descartados com o mesmo motivo e o grupo some. Duplo clique não
  dispara dois lotes.

- [x] **Cards que a API recusaria ficam fora**
  Card com execução ativa ou PR aberto não tem o botão da linha e não entra no lote. Sem card descartável,
  "Descartar todas" não aparece.

- [x] **Resultado parcial no lote**
  Se a API recusar um card no meio do lote, os já descartados ficam em Descartados e os seguintes são
  tentados. O diálogo fica aberto com "<x> de <n> foram para Descartados. Estas ficaram:", a lista
  "<título>: <motivo traduzido>" e o formulário com o motivo usado.

- [x] **`discard.via` respeitado**
  Num board com `discard.via`, o diálogo do lote diz "serão <n> execuções de agente" e o anúncio diz "O board
  vai rodar <etapa> uma vez por tarefa descartada (<n>).".

- [x] **Card descartado continua em Descartados**
  Depois de Sincronizar, o card descartado segue em Descartados mesmo com a spec ainda fora do fluxo.

- [ ] **Só para o papel `trigger`**
  Viewer não vê "Descartar" nem "Descartar todas", e `POST .../discard` direto recebe recusa. Coberto por
  teste de componente e de rota; não conferido no app, que exigiria uma segunda conta com papel viewer.

- [ ] **Anúncio do resultado parcial por leitor de tela**
  O bloco de resultado parcial é um `<output>` inserido já preenchido. Se o leitor o anuncia não dá para medir
  sem leitor de tela. O anúncio de contagem ("Tarefas que foram para Descartados: 2.") sai pela região viva do
  quadro e foi observado.

- [ ] **Lote acima de 60 cards e `AUTH_RATE_LIMITED`**
  Não medido: o rate limit está desligado na pilha local (sem `ARCJET_KEY`).

## Roteiro de teste manual

Pré-requisito: `pnpm emulators`, `pnpm seed`, `pnpm dev`; entrar pelo GitHub do emulador; importar o
`sample-app` e Sincronizar backlog.

1. Runner online sem cabeçalho. Registrar um runner no emulador com `lastSeenAt` no futuro e abrir o popover
   da barra superior. Esperado: sem "Seus runners", sem "Versão", lista começando no runner.
2. Selo de board. Gravar duas `run` com `active: true` em boards distintos para o mesmo runner (`slots: 2`).
   Esperado: dois selos de 96 px abaixo de "Online"; nome longo cortado com reticências.
3. Todos offline. Colocar `lastSeenAt` no passado. Esperado: título, explicação, "Offline", comando e link
   de credenciais; nenhum selo de board.
4. Descartar uma linha. Em Não prontas, grupo "Status fora do fluxo", clicar "Descartar <título>". Esperado:
   motivo "Status <status> fora do fluxo do board". Trocar o texto por espaços e confirmar: "Escreva o
   motivo.". Escrever "Motivo de teste" e confirmar: card em Descartados; Sincronizar não o tira de lá.
5. Descartar todas. Com três cards fora do fluxo, clicar "Descartar todas". Esperado: título "Descartar 3
   tarefas". Confirmar com duplo clique: três descartes, uma só rodada, grupo some, anúncio "Tarefas que foram
   para Descartados: 3.".
6. Lote com recusa. Abrir o diálogo, dar `activeRunId` a um dos cards no Firestore e confirmar. Esperado:
   "2 de 3 foram para Descartados. Estas ficaram:" com o título e o motivo traduzido; formulário com o mesmo
   motivo.
7. `discard.via`. Pôr `config.discard.via` numa etapa do board e abrir o lote. Esperado: "serão 3 execuções de
   agente".
8. Viewer. Entrar com conta viewer do board. Esperado: nenhum dos dois botões.
9. Repetir 1 a 5 em tema claro e escuro e com a janela em 390 px de largura.
