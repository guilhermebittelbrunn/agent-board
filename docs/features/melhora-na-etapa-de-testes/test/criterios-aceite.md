# Critérios de Aceite (Checklist)

Marcação: `[x]` = PASS medido nesta etapa; `[ ]` = falhou ou ficou sem medição (o texto diz qual). O meio da
prova vem no fim de cada critério.

- [x] **Pilha de teste sobe em portas livres e devolve as URLs**
  `pnpm stack:up` reserva oito portas livres, gera `firebase.test-stack.json` na raiz do worktree, sobe
  emuladores, API e app e só termina quando os três respondem. A saída e `.test-stack/env` trazem `STACK_APP_URL`,
  `STACK_API_URL`, as portas `E2E_*` e os hosts dos emuladores, e `.test-stack/state.json` guarda portas e PIDs.
  O app fala com a API (o preflight devolve `access-control-allow-origin` com a origem do app) e o login no
  emulador do projeto `demo-next-boilerplate` funciona. Status: PASS. Meio: `stack:up` real, `curl` em
  `/health/ready` (`{"data":{"ready":true}}`), agent-browser entrando com a conta do seed.

- [x] **Faixa de portas pelo ambiente**
  Com `TEST_STACK_PORT_RANGE=<início>-<fim>` as portas escolhidas ficam dentro da faixa. Faixa malformada
  (`abc`), invertida (`41500-41300`) ou com menos de oito portas (`41000-41003`) sai com código 1 antes de subir
  qualquer processo, e a mensagem cita a variável. Sem a variável o comando usa portas efêmeras (49909 a 49916
  numa das execuções). Status: PASS. Meio: manual, `pnpm stack:run`.

- [x] **Duas execuções simultâneas nunca pegam a mesma porta**
  Dois worktrees com pilha de pé ao mesmo tempo ficaram com conjuntos disjuntos (62948 a 62955 e 64441 a 64448).
  Uma porta presa por servidor externo, em IPv4 (`127.0.0.1:41002`) e em IPv6 (`::1:41005`), foi pulada. A
  retomada de trava cujo dono morreu fica nos testes de `stackPorts`. Largada no mesmo segundo não foi medida.
  Status: PASS, com essa ressalva. Meio: duas pilhas reais, manual e unit.

- [ ] **Troca de porta e nova tentativa no boot**
  Com quatro portas do bloco ocupadas por servidores externos depois da reserva, a tentativa 1 falhou
  (mensagem "tentativa 1 de 3: seed não respondeu em ..."), o comando soltou as reservas e a tentativa 2 subiu
  em portas novas, com saída 0 e `attempt: 2` no estado. Nenhuma porta da tentativa 1 ficou aberta. A saída
  com código 1 depois da terceira tentativa, citando serviço, URL e log, não foi provocada: só a mensagem de
  faixa esgotada foi medida. Status: 🔒 parcial. Meio: manual.

- [x] **Derrubar libera tudo e só o que é do worktree**
  `pnpm stack:down` terminou em cerca de 2 s, imprimiu as oito portas liberadas e saiu com 0. Nenhum
  `next`, `firebase` ou `java` do worktree ficou vivo, e as travas sumiram. Os `pnpm dev` de outro diretório em
  3000 e 3002 e um emulador alheio em 8080 continuaram de pé; o servidor de teste que eu mesmo abri em 3000 foi
  encerrado só pelo meu PID. Sem estado, o comando diz "não havia pilha" e sai com 0. Status: PASS. Meio: `lsof`
  antes e depois, `ps`.

- [x] **Pilha já existente no mesmo worktree**
  Um segundo `pnpm stack:up` imprime "este worktree já tem uma pilha de teste de pé", repete as URLs e sai com 0
  sem subir outra. O caso de estado com PIDs mortos não foi medido. Status: PASS para PIDs vivos. Meio: manual.

- [x] **`stack:run` para e2e e suíte de emulador**
  `pnpm stack:run pnpm test` (14 de 14 tarefas, 151 testes de emulador) e `pnpm stack:run pnpm e2e` (20 de 20)
  passaram com 3000, 3002 e 8080 ocupadas por outros processos, e liberaram reservas e config. Duas coisas a
  saber: a primeira rodada de `pnpm test` falhou em dois testes de `apps/e2e/__tests__/stackEnv.test.ts` que liam
  as variáveis da pilha isolada (corrigido aqui), e `stack:run pnpm e2e` falha com "Another next dev server is
  already running" se o mesmo worktree ainda tem o `stack:up` de pé (o Next trava `.next/dev` por diretório).
  Ctrl+C no meio não foi testado. Status: PASS. Meio: execução real.

- [ ] **Sem o comando novo, tudo nas portas de hoje**
  Sem `TEST_STACK_FIREBASE_CONFIG`, `urls.ts`, `stackEnv.ts`, `playwright.config.ts` e o runner de emulador
  mantêm 3000, 3002, 9099, 8080, 9199 e 4001, e os testes de unidade confirmam isso. O `pnpm test` da raiz com
  portas fixas não terminou verde: ele reaproveitou os emuladores de outra sessão, que caíram no meio, e três
  testes de storage deram `ECONNREFUSED 127.0.0.1:9199`. É interferência do ambiente, não da branch, e é o caso
  que o `stack:run` existe para evitar. Status: 🔒 inconclusivo. Meio: unit, e execução com portas fixas
  contaminada.

- [x] **Config gerado fora do git**
  `firebase.test-stack.json` e `.test-stack/` não aparecem em `git status` com a pilha de pé nem depois do
  `stack:down`. O `AGENTS.md` que o `next dev` gera em `apps/api` e `apps/app` aparece como não rastreado e foi
  apagado à mão. Status: PASS. Meio: `git status`.

- [x] **`analista-qa` e `/test` usam a pilha própria**
  `kit/commands/test.md` (linha 9) e `.claude/commands/test.md` (linhas 27 e 138) mandam nunca reutilizar porta
  ocupada, subir a própria pilha e derrubar só o que subiu. O `analista-qa.md` manda registrar as portas e o
  `stack:down` no relatório. Falta nele dizer que `stack:run pnpm e2e` exige o `stack:down` antes quando o
  worktree tem pilha de pé. Status: PASS por leitura, com a lacuna anotada. Meio: leitura.

- [x] **Limite de novas tentativas no `board.yml`**
  `limits.maxStageRetries` aceita 0 a 3 e vale 1 quando ausente. A tela de leitura do `board.yml` do
  `sample-app` (sem o campo) mostra "Novas tentativas: até 1 por etapa que falhar". Status: PASS. Meio: unit
  (`boardConfig.test.ts`) e e2e.

- [x] **Etapa que falha volta sozinha para a fila**
  Com o executor de teste devolvendo `failed`, a execução `drag` terminou em falha, o card ficou em `Rodando` com
  "Tentativa 2 de 2" e uma segunda execução nasceu com `trigger: retry`. No Firestore, `retries` ficou em 1 e
  `activeRunCount` em 1 durante a repetição e em 0 no fim. Dentro de ciclo, o item continua `running` e, num ciclo
  parado, a falha fica `failed`. Status: PASS. Meio: e2e, teste de emulador novo e unit.

- [x] **Falhas que nunca repetem**
  Uma execução que passou do prazo (`expire`) deixou o card `Falhou` com "O agente não respondeu em 45 min." e
  nenhuma execução nova (três execuções no total). Um `complete_stage` com `runnerExit: "turn_limit"` deixou o
  card `Falhou` com "A sessão passou do limite de 200 turnos." e sem selo de tentativa. `no_runner` e
  `no_credential` seguem só em unit. Status: PASS. Meio: e2e, chamada HTTP ao contrato e unit.

- [x] **Depois do limite, `failed` como hoje**
  Depois da segunda falha o card ficou `failed` com `retries: 1` e o botão "Rodar de novo". Rodar de novo zerou
  `retries` (0 no documento) e a execução nova não mostrou selo. O caso `maxStageRetries: 0` fica só nos testes
  de `cardState`. Status: PASS. Meio: e2e e unit.

- [x] **Linha do tempo mostra cada tentativa**
  A linha do tempo do card tem dois relatórios "Falhou" e um evento de `agent-board` com "Tentativa 2 de 2: a
  execução anterior terminou em falha. O board disparou a etapa de novo.", entre os dois. Status: PASS.
  Meio: e2e.

- [x] **Card mostra a tentativa em curso**
  O selo "Tentativa 2 de 2" aparece ao lado de "Rodando" em dark desktop, light desktop, light 390 px e dark
  390 px, sem quebrar o cartão. Com o card `Falhou`, o selo some. O motivo do limite de turnos aparece em dark
  390 px. Status: PASS. Meio: e2e com screenshots em `test/e2e/` (descartados pelo `.gitignore`; o texto do
  relatório é a prova).

- [x] **Regra do `kit`**
  O bloco do kit e o espelho em `.claude/commands/test.md` têm a regra de porta ocupada. Status: PASS. Meio:
  leitura.

## Roteiro de teste manual

1. `export JAVA_HOME=/opt/homebrew/opt/openjdk@21 PATH="/opt/homebrew/opt/openjdk@21/bin:$PATH"` e
   `pnpm stack:up`. Esperado: oito linhas de variáveis, `STACK_APP_URL` e `STACK_API_URL` em portas altas.
2. `curl "$STACK_API_URL/health/ready"`. Esperado: `{"data":{"ready":true}}`.
3. Abrir `$STACK_APP_URL/pt-br/sign-in`, entrar com a conta do seed (e-mail e senha em
   `apps/e2e/support/seedAccounts.ts`). Se o clique em "Entrar" não enviar, pressione Enter no campo da senha.
   Esperado: `/pt-br/boards`.
4. No Firestore do emulador, grave `github.login` no documento do usuário (campo `github` com `id`, `login`,
   `name`, `avatarUrl`), recarregue e crie o board do `sample-app` em `/pt-br/boards/new`. Esperado: tela de
   regras com "Novas tentativas: até 1 por etapa que falhar".
5. Sincronize o backlog, e com as variáveis de `.test-stack/env` mais `NEXT_PUBLIC_FIREBASE_PROJECT_ID=demo-next-boilerplate`
   rode `pnpm --filter api fake-executor script agent-board-demo--sample-app search-cards failed failed`.
6. No menu "Ações" do card "Busca por texto nos cards", escolha "Mover para Revisando" e confirme. Esperado:
   cerca de 6 s depois, selo "Tentativa 2 de 2"; depois mais 3 s, "Falhou" e "Rodar de novo".
7. Abra o card. Esperado: dois relatórios "Falhou" e o evento "Tentativa 2 de 2".
8. Rode `fake-executor script ... silent`, "Rodar de novo", depois `fake-executor expire ...`. Esperado:
   "Falhou", "O agente não respondeu em 45 min.", sem selo e sem execução nova.
9. Repita o tema (botão do cabeçalho) e a largura de 390 px nos passos 6 e 8.
10. `pnpm stack:down`. Esperado: "pilha derrubada" com as oito portas; `lsof -iTCP -sTCP:LISTEN -P -n` sem elas.
