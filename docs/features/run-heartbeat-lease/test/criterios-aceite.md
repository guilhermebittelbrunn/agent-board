# Critérios de Aceite (Checklist)

Status medido no `/test` de 2026-12-02. `[x]` quer dizer que o critério passou com medição feita nesta etapa; o meio
está no fim de cada parágrafo. Detalhe e números em [`report.md`](report.md).

- [x] **Run local que perde o runner fecha com `runner_lost` no próximo tick**
  Uma run `local`, pega por um runner e com pelo menos um heartbeat, que fica mais de 3 minutos
  (`RUN_HEARTBEAT_LOST_MS = 180_000`) sem novo heartbeat sai de `running` na primeira leitura do board depois disso,
  com `outcome: failed` e `endReason: runner_lost`. Exatamente 3 minutos ainda conta como vivo; 3 minutos e 1 segundo
  já fecha. O fechamento depende de alguém ler o board (o tick roda na leitura), então a run pode ficar além dos 3
  minutos enquanto ninguém abre a tela. Meio: unitário, emulador e runner real com `kill -9`.

- [x] **Run pega que ainda não mandou heartbeat não fecha por `runner_lost`**
  Enquanto o runner clona e roda o `environment.install`, ele não manda heartbeat. Nesse intervalo, com
  `lastHeartbeatAt: null`, a run segue `running` por mais longo que seja o install, e só o prazo da etapa (45 min
  por padrão) a encerra. Uma run que perde o runner antes do primeiro heartbeat cai no `timeout`, não no
  `runner_lost`. Meio: emulador (tick 10 min depois do claim) e runner real com install de 200 s.

- [x] **`lastHeartbeatAt` gravado como `Timestamp` a cada heartbeat aceito**
  A run nova nasce com `lastHeartbeatAt: null`. Cada heartbeat de run ativa grava o campo como `Timestamp` do
  Firestore na mesma escrita de `turns` e `updatedAt`, e o valor avança a cada envio. O mapper devolve ISO; documento
  antigo sem o campo lê `null`. O campo não sai no `RunDTO`. Meio: unitário do mapper, emulador e leitura do
  documento durante a run real.

- [x] **Run não pega continua na regra de `no_runner`**
  Uma run `local` sem `runnerId` segue a regra antiga: fecha com `no_runner` depois da janela de espera pelo claim,
  e nunca com `runner_lost`. Os filtros de `findUnclaimed` e `findLost` não se sobrepõem. Meio: unitário e suíte de
  emulador existente (`runnerClaim.emulator.test.ts`).

- [x] **Runs `fake` e `cloud` nunca fecham por `runner_lost`**
  O filtro só olha runs de executor `local`. Uma run `fake` ou `cloud` com `lastHeartbeatAt` antigo, ou sem ele,
  continua na regra de cada executor. Meio: unitário (`runnerClaim.test.ts`).

- [x] **Run que vence o prazo e também está silenciosa fecha uma vez, com `timeout`**
  Quando a mesma run está além do prazo da etapa e sem heartbeat há mais de 3 minutos, o tick fecha com `timeout`
  e pula o id na passada do `runner_lost`. Não há segunda escrita nem segundo evento. Meio: unitário
  (`orchestratorTick.test.ts`).

- [x] **Com tentativas sobrando, o card volta para a fila e a linha do tempo diz por quê**
  Com `maxStageRetries` maior que zero, o `runner_lost` agenda uma nova tentativa depois do `retryBackoffMs` (30 s
  na primeira) e a linha do tempo ganha "Tentativa 2 de N: o runner parou de responder na execução anterior. O board
  dispara a etapa de novo em 30 s.". O card fica `queued` até a nova run ser pega. Meio: unitário, emulador e runner
  real, com o texto lido na página do card.

- [x] **Sem tentativas, o card fica `failed` com o motivo traduzido**
  Esgotadas as tentativas (ou com `maxStageRetries: 0`), o card fica `failed` e mostra "O runner parou de responder
  no meio da etapa. Confira se a máquina está ligada e rode de novo." no card do quadro e na página do card, ao lado
  do botão "Rodar de novo". O texto aparece em tema claro e escuro, no desktop e no mobile (390 px), sem estourar a
  largura da tela. Meio: unitário de `cardRunReason` e browser.

- [x] **Runner que volta recebe `active: false` e não escreve no card**
  Se a máquina acorda depois do fechamento, o heartbeat da run antiga responde 200 com `{ active: false }` e não
  grava nada (`lastHeartbeatAt` e `turns` ficam como estavam). O runner para a sessão e chama o `finish`, que
  responde 200 `{ recorded: true }`, grava `runnerFinishedAt`, libera o runner e não acrescenta a nota de fim na
  linha do tempo. Heartbeat ou `finish` de outro runner continuam com 403 `RUNNER_RUN_MISMATCH`, e ferramentas do
  agente com o token da run fechada continuam com 409 `AGENT_RUN_CLOSED`. Meio: emulador e runner real
  (`SIGSTOP`/`SIGCONT`); os dois códigos de erro, pelos unitários existentes.

- [x] **Descoberta local que perde o runner mostra o texto novo**
  Uma descoberta encerrada com `endReason: runner_lost` mostra, no aviso "A descoberta não terminou.", o texto "O
  runner parou de responder no meio da descoberta. Confira se a máquina está ligada e comece de novo.", em tema claro
  e escuro. O fechamento da run de descoberta usa o mesmo `endRun` do card, sem nova tentativa. Meio: browser, com o
  documento da descoberta criado por script no emulador; o fechamento real de uma descoberta pelo tick não foi
  medido.
