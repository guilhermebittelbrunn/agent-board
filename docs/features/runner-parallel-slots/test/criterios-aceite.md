# Critérios de Aceite (Checklist)

Legenda: ✅ verificado · ❌ falhou · 🔒 não verificado (a causa vem junto). O meio de cada medição está entre
colchetes: unit, rota, emulador, runner real (processo `agent-board-runner` de verdade contra uma API de
mentira e um agente de teste), e2e (app dirigido com `agent-browser`) ou manual.

- [x] **Opção `--slots` no `start`** ✅ [unit `cli.test.ts`, runner real]
  `agent-board-runner start --slots <n>` aceita inteiros de 1 a 4 e, sem a opção, roda com 1 vaga, como antes.
  Valores fora da faixa ou não numéricos (`0`, `5`, `2.5`, `x`) devolvem a mensagem "--slots precisa ser um
  número inteiro de 1 a 4" e o código de uso, sem registrar trava de runner nem fazer poll. A linha de partida do
  log diz quantas vagas o runner usa; no runner real saiu "com 2 vagas a cada 1 s".

- [x] **Opção `--slots` no `service install`** ✅ parcial, 🔒 na instalação de verdade [unit `cli.test.ts`, `service.test.ts`]
  `service install --slots <n>` leva `--slots <n>` para os argumentos do LaunchAgent ou da unit systemd só quando
  `n > 1`; com 1 ou sem a opção o arquivo sai idêntico ao de antes, e uma opção inválida é recusada no parse. Medi a
  geração do arquivo pelos testes de `serviceProgram`, do plist e da unit. A instalação de verdade (gravar em
  `~/Library/LaunchAgents` e chamar `launchctl`) não foi feita: mexeria no serviço da máquina de quem roda o QA.

- [x] **Cada vaga roda de forma independente** ✅ [unit `poll.test.ts`, runner real]
  Com `--slots 2`, o runner pega um segundo trabalho enquanto o primeiro roda, cada um no próprio worktree
  (`runaaa` e `runbbb` ao mesmo tempo em `worktrees/`). Uma etapa que falha fecha só o próprio card e libera só a
  própria vaga (coberto em `poll.test.ts`; não provoquei falha no runner real). A limpeza de sobras não toca run
  viva do mesmo processo, inclusive sem arquivo de pid e com a pasta velha (teste novo em `leftovers.test.ts`).

- [x] **O board entrega no máximo `slots` runs ativos** ✅ [unit, emulador]
  O `claim` conta os runs ativos do runner dentro da transação e devolve `{ job: null }` com as vagas cheias.
  No emulador, três `claim` simultâneos de um runner de 2 vagas com três runs na fila deixam exatamente dois runs
  com ele e `currentRunIds` com dois ids. Run inativo deixa de contar no `claim` seguinte e `slots` fora de 1..4
  responde `400` (`runnerRoutes.test.ts`, `runner.test.ts` do contrato).

- [x] **Runner antigo continua com uma vaga** ✅ [unit, emulador]
  Quem manda `{}` ou `{ version, kinds }` sem `slots` conta 1 vaga. Documento gravado antes da mudança, só com
  `currentRunId` de um run ativo, segue ocupado até esse run acabar: medido no emulador (teste novo em
  `runnerClaim.emulator.test.ts`), onde o primeiro `claim` grava `currentRunIds: [id]` e, com o run encerrado,
  o `claim` seguinte entrega o run na fila e troca a lista para o id novo.

- [x] **Duas etapas do mesmo card nunca rodam juntas** ✅ [runner real, unit]
  O board continua recusando segundo disparo com run ativo (`CARD_RUN_ACTIVE`, fora do diff). Com dois jobs na
  mesma branch entregues juntos ao runner real, as sessões rodaram uma depois da outra e nenhuma falhou com
  "already checked out"; a segunda só começou depois que a primeira saiu. `poll.test.ts` cobre a espera por branch.

- [x] **Cards diferentes do mesmo repositório em paralelo** ✅ [runner real]
  Dois jobs de branches diferentes do mesmo repositório rodaram juntos em worktrees separados do mesmo clone, e as
  três branches (`feat/spec-aaa`, `feat/spec-bbb`, `feat/spec-ccc`) terminaram com o commit do agente de teste.
  Não foi possível medir a trava do repositório sob disputa de verdade; a remoção do worktree dentro da trava só
  tem o caminho feliz coberto.

- [x] **Interrupção de todas as vagas** ✅ parcial, 🔒 no segundo Ctrl+C [runner real, unit]
  `SIGTERM` e o primeiro `SIGINT` com duas etapas em andamento: as duas viram `complete_stage` com
  `outcome: failed` e `runnerExit: interrupted`, os dois `finish` chegam, os worktrees somem, nenhum processo do
  agente sobra e o runner sai com código 0 depois das duas. O atalho novo (sinal já abortado na entrada do
  `runJob`: não clona, fecha como `interrupted`) tem teste novo. O segundo Ctrl+C depois de 1 s não foi
  exercitado de verdade, porque o encerramento limpo terminou antes (1,5 s); fica no `supervisor.test.ts`.

- [x] **Log identifica a run de cada linha** ✅ [unit `runJob.test.ts`, runner real]
  No runner real toda linha de uma run saiu com `[spec-aaa · runaaa]`, inclusive a saída do git (`! To file://…`)
  e as linhas da sessão; as de partida, poll e encerramento ficaram só com o id do runner.

- [x] **Ocupação na página de credenciais** ✅ [e2e, unit `runnerList.test.tsx`]
  Runner de 3 vagas com duas runs mostra "2 de 3 vagas ocupadas" e uma linha por run: "Ocupado com search-cards ·
  Análise" (coluna, por ser deste board) e "Ocupado com dark-theme · develop" (chave da etapa, por ser de outro
  board). Runner de 2 vagas sem run mostra "0 de 2 vagas ocupadas" e "Sem etapa em andamento". Runner de 1 vaga
  mostra só "Ocupado com keyboard-shortcuts · Análise", sem linha de vagas. Medido em claro, escuro e 375 px.

- [x] **Navbar e ciclo contam vagas** ✅ [e2e, rota `boardCyclesRoutes.test.ts`]
  O popover lista um link por run (dois para o runner de 3 vagas, apontando para o card certo, inclusive de outro
  board). No formulário de novo ciclo, "Até 2" não mostra aviso com runners de 3 e 2 vagas online e mostra a copy
  nova ("…dois runners, ou um iniciado com --slots 2. Agora você tem 1.") com um runner de 1 vaga. A recusa da API
  com `CYCLE_RUNNERS_UNAVAILABLE` está nos testes de rota; não criei ciclo de verdade, porque o board de teste
  não tem tarefa pronta.

- [ ] **Duas pilhas de teste em worktrees diferentes sem conflito de porta** 🔒
  A spec pede medir isso. Só existe um worktree nesta máquina e o `stack:up` daqui subiu em portas próprias
  (58948 a 58955) e as devolveu no `stack:down`. Duas pilhas simultâneas exigem um segundo worktree com
  dependências instaladas, o que fica fora desta rodada.

## Roteiro de teste manual

Pré-requisito: `pnpm stack:up` (JDK 21 no `PATH`), e uma conta de QA do emulador. As senhas do seed do emulador
estão em `docs/SETUP.md`; não as repita em artefato.

1. Entre pelo botão do GitHub (popup do emulador) com `qa-runner-slots@example.com` e importe o repositório
   `agent-board-demo/sample-app` em "Novo board".
2. Semeie três runners do dono do board no Firestore do emulador: um com `slots: 3` e `currentRunIds` com dois
   runs ativos (um do board, um de outro), um com `slots: 1` e um run, um com `slots: 2` e `currentRunIds: []`.
3. Abra `/pt-br/boards/<id>/credentials`. Esperado: "2 de 3 vagas ocupadas" com duas linhas, "0 de 2 vagas
   ocupadas" com "Sem etapa em andamento", e nenhuma linha de vagas no runner de 1 vaga.
4. Abra o popover "Runners: N online" na navbar. Esperado: um link por run em andamento.
5. Abra `/pt-br/boards/<id>/cycles/new` e marque "Até 2". Esperado: sem aviso. Revogue (`deletedAt`) os runners de
   2 e 3 vagas, recarregue e marque "Até 2" de novo. Esperado: aviso com "Agora você tem 1."
6. Repita 3 e 5 em tema claro, escuro e com a janela em 375 px.
7. No terminal: `agent-board-runner start --slots 2 --repo-base file://… --agent-command …` com dois cards. Esperado:
   dois worktrees em `~/.agent-board-runner/worktrees`, log com prefixo por run; Ctrl+C deixa as duas etapas como
   "interrompida" no card e nenhum agente em `ps`.
8. `agent-board-runner start --slots 0` (e `5`, `2.5`, `x`). Esperado: a mensagem de uso e saída com código 2.
