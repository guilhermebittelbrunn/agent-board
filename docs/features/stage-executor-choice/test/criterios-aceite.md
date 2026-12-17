# Critérios de aceite: escolher onde a etapa roda

Status de cada item no `report.md`. Meios: unit/rota (Vitest), e2e (agent-browser no emulador), manual.

- [ ] **Run local espera vaga com os runners ocupados**
  Com todos os runners online do dono cheios e capazes do tipo da run, a run local promovida não termina `no_runner`
  depois de `RUNNER_CLAIM_GRACE_MS`. Ela começa quando uma vaga abre e o prazo da etapa conta a partir do `claim`. Com
  runner offline, sem login do Claude ou de outro tipo, termina `no_runner` aos 4 minutos. Espera acima do
  `stageTimeoutMinutes` termina `timeout`.

- [ ] **Diálogo oferece só o que a etapa aceita e a pessoa tem**
  Em arrasto, "Rodar de novo" e "Aprovar e seguir", o diálogo mostra Automático, Runner local e Nuvem, com Automático
  marcado, quando os dois executores servem. Com um só, o seletor some. Com todos os runners ocupados, Runner local
  avisa que a etapa espera vaga. As opções vêm de `GET /boards/:id/executor-options`, lidas ao abrir.

- [ ] **Recusa da escolha com código próprio**
  Pedido de Runner local ou Nuvem que não serve recebe 409 `RUN_EXECUTOR_CHOICE_UNAVAILABLE`. O diálogo continua
  aberto, volta para Automático, relê as opções e mostra a copy de `apiErrors`; no arrasto o card volta à coluna de
  origem. Em Automático as recusas seguem `RUN_NO_CREDENTIAL_FOR_STAGE` (409) e `RUN_EXECUTOR_UNAVAILABLE` (503). Um
  `viewer` recebe a recusa de papel antes de qualquer checagem.

- [ ] **Nuvem com runners online vai para a nuvem**
  Com runner online e tarefa agendada da etapa, escolher Nuvem grava `requestedExecutor: "cloud"` e a promoção dá
  `executor: "cloud"`; nenhum runner pega a run. Em Automático, com runner online, a etapa vai para o runner.

- [ ] **Escolha explícita nunca troca de executor sozinha**
  Runner local escolhido e runners desligados antes da promoção ou do claim: `no_runner`, retentativa com
  `requestedExecutor: "local"`, nada vai para a nuvem. Nuvem escolhida e tarefa apagada antes da promoção:
  `no_credential`.

- [ ] **Herança da escolha no disparo avulso**
  `retry` e `usage_limit` herdam o pedido da run anterior. `transition`, `pr_comment`, `pr_conflict` e `pr_checks`
  nascem em Automático. "Rodar de novo" passa pelo diálogo, em Automático. A resposta a pergunta herda quando quem
  responde é quem disparou a run que perguntou.

- [ ] **Linha do tempo e aba de execuções**
  O evento de disparo com escolha explícita mostra o executor ("disparou a etapa na nuvem"); em Automático, a frase
  de antes. A aba Execuções mostra "Nuvem", "Executor de teste" ou o runner. Runs antigas aparecem como antes.

- [ ] **Novo ciclo com escolha e plano**
  O Novo ciclo tem o seletor com Automático marcado, sob a mesma regra do diálogo, e uma lista "Onde cada etapa roda"
  com o motivo de cada queda para Automático. A API calcula o mesmo plano, grava no ciclo e recusa com 409
  `RUN_EXECUTOR_CHOICE_UNAVAILABLE` a escolha que não serve. `viewer` não dispara `GET /executor-options`.

- [ ] **Ciclo segue o plano gravado**
  Primeira etapa, transições, retrabalho e retentativa nascem com o executor do plano. O ciclo na fila usa o plano
  gravado na criação. Card que sai do ciclo por pergunta e é respondido por quem o iniciou roda no executor do plano;
  a etapa seguinte vai em Automático.

- [ ] **Vagas só quando o plano usa runner**
  Com duas specs, `CYCLE_RUNNERS_UNAVAILABLE` só vale quando alguma etapa do plano não é Nuvem. Ciclo em Nuvem com
  duas specs e nenhum runner online é criado. No emulador a checagem de vagas continua pulada.

- [ ] **Tela do ciclo mostra escolha e plano**
  O detalhe mostra a escolha e, quando não é Automático, a lista por etapa com o motivo. Ciclo antigo aparece em
  Automático, sem lista.

- [ ] **Descoberta com escolha e caminho para a nuvem**
  A Nova descoberta mostra o seletor com as opções que `specAuthoring.runners` aceita e a pessoa tem. Em Automático,
  sem runner online e com a tarefa da etapa `spec`, a descoberta roda na nuvem. O disparo manda o id da descoberta em
  `cardId` e `slug` vazio. A escolha fica na descoberta e na run, e o detalhe a mostra.

- [ ] **Tema e responsivo**
  Seletor, lista de plano e rótulos legíveis em tema claro e escuro, e em 375 px, sem sobreposição nem corte.

## Roteiro de teste manual

Ambiente: `pnpm stack:up`, login com conta do seed, importar `agent-board-demo/sample-app` pelo "Entrar com GitHub" do
emulador, "Sincronizar backlog".

1. Quadro: menu de ações de "Busca por texto nos cards" > "Mover para Análise". Esperado: diálogo com "Onde roda",
   Automático marcado. Escolher Nuvem e "Disparar Análise": a linha do tempo mostra "disparou a etapa na nuvem".
2. Aba Execuções do mesmo card: as runs aparecem como "Executor de teste" (o emulador troca a nuvem pelo executor de
   teste).
3. Ciclos > Novo ciclo: marcar uma tarefa, escolher Nuvem. Esperado: lista "Onde cada etapa roda" com Nuvem. Iniciar.
   O detalhe mostra "Onde roda: Nuvem" e a lista.
4. Descobertas: seletor "Onde roda" com as três opções; "Começar descoberta" cria a descoberta.
5. Fora do emulador (`manual`, precisa de runner e tarefa agendada reais): derrubar o runner com o diálogo aberto,
   escolher Runner local, confirmar. Esperado: diálogo aberto, volta a Automático, toast com a copy do 409, card de
   volta à coluna de origem.
6. Fora do emulador (`manual`): runner `--slots 1` ocupado por mais de 4 minutos e outra run local do mesmo dono:
   a segunda espera e começa quando a vaga abre.
7. Como `viewer`: abrir Novo ciclo e conferir no Network que não sai `GET /executor-options`.
