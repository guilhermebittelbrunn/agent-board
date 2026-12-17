# Critérios de Aceite (Checklist)

Legenda: [x] passou, [ ] não passou ou não medido. Cada critério termina com `Status` (✅ passou, ❌ falhou,
🔒 não verificado) e o meio usado. Os meios são unit (Vitest sem processo externo), emulador (`test:emulator`),
pilha própria (`stack:up` com o app dirigido pelo `agent-browser`) e leitura de código.

- [x] **A execução guarda o id da sessão**
  Ao terminar uma execução local que abriu sessão, o documento `run` passa a ter `sessionId` com o id do evento
  `init`. Execução que não abriu sessão, da nuvem ou do executor de teste fica com `sessionId: null`. A nota
  "Sessão local: …" da linha do tempo continua como está.
  Status: ✅ unit (`runnerRoutes`, `runnerJob`, `session.test.ts`) e emulador (`runSession.emulator`). Na pilha
  própria, as execuções do executor de teste ficaram sem `sessionId`, como o critério manda.

- [x] **O runner mantém o worktree só em `turn_limit`**
  Quando a sessão de um card termina em `turn_limit` e trouxe `session_id`, o runner não apaga
  `worktrees/<worktreeId>`, grava a marca em `kept/<worktreeId>.json` e manda `worktreeKept: true` no `finish`.
  Qualquer outro fim (sucesso, erro, prazo, parada, limite de uso) apaga o worktree como hoje. Descoberta e
  auditoria nunca mantêm worktree.
  Status: ✅ unit (`runJob.test.ts` com `stub-agent` batendo o limite de verdade; fim por outro motivo apaga a
  pasta e não cria `kept/`). Com `keepWorktrees: true` o teste novo confirma que a marca some depois de uma
  continuação que termina bem e volta a existir quando ela bate o limite de novo.

- [x] **O card sabe que pode continuar**
  Depois do `finish` com `worktreeKept`, o `lastRun` do card ganha `continuation` com o nome do runner, o login do
  dono, `keptAt` e `continuations`. Se o card já tem outra última execução (alguém rodou de novo no meio), o
  `finish` não toca no card. Execução que não terminou em `turn_limit` não ganha `continuation`, mesmo com
  `worktreeKept`.
  Status: ✅ emulador (`runFinishContinuation.emulator`, 3 testes passando contra o Firestore real do emulador).

- [x] **"Continuar" aparece ao lado de "Rodar de novo"**
  Para quem pode disparar etapas, o card `failed` cuja última execução nesta etapa terminou em `turn_limit` com
  `continuation` mostra "Continuar" antes de "Rodar de novo". Sem `continuation` (nuvem, runner antigo), só
  "Rodar de novo" aparece. Leitor sem papel de disparo não vê nenhum dos dois.
  Status: ✅ unit (`cardRunActions.test.tsx`) e pilha própria: no quadro e no detalhe do card apareceu "Continuar"
  (primário) antes de "Rodar de novo" (contorno) em tema claro, escuro e 390 px. A ausência do botão sem
  `continuation` e o leitor sem papel de disparo só foram medidos por unit.

- [x] **Indisponível com o motivo**
  Com `continuations >= 1`, o botão fica desabilitado e a linha de razão diz que a etapa já continuou uma vez.
  Passadas 72 h de `keptAt`, fica desabilitado e a linha diz que o runner descartou a sessão. Nos dois casos
  "Rodar de novo" segue habilitado e funciona.
  Status: ✅ pilha própria. Limite: botão `disabled`, texto "Esta etapa já continuou uma vez. Rode de novo para
  começar do zero.". Prazo (80 h): botão `disabled`, texto "O runner descarta a sessão guardada depois de 72 h.
  Rode de novo para começar do zero.". "Rodar de novo" habilitado nos dois. O clique em "Rodar de novo" não foi
  exercitado (comportamento antigo).

- [x] **A API repete cada checagem**
  `POST /boards/:id/cards/:slug/continue` responde `CARD_CONTINUE_UNAVAILABLE`, `CARD_CONTINUE_LIMIT_REACHED`,
  `CARD_CONTINUE_EXPIRED` (409), `CARD_CONTINUE_NOT_OWNED` (403), `CARD_CONTINUE_RUNNER_UNAVAILABLE` (409),
  `CARD_RUN_ACTIVE` (409) e `CARD_NOT_FOUND` (404) nos casos da tabela 4.4, sem criar execução. Leitor sem papel
  `trigger` recebe a recusa do guard. Cada código tem texto no `apiErrors`.
  Status: ✅ unit (`boardCardContinueRoute`, `orchestratorContinue`, `planContinue`; `apiErrorCodes` com 2
  testes). Na pilha própria foram exercitados UNAVAILABLE, RUNNER_UNAVAILABLE e NOT_OWNED, com o texto traduzido
  no toast. LIMIT_REACHED e EXPIRED só por unit, porque a tela já desabilita o botão nesses casos.

- [x] **Só o dono do runner continua**
  Outra pessoa com papel de disparo que clica recebe `CARD_CONTINUE_NOT_OWNED` com o texto que explica que a
  sessão usa a assinatura do dono. Nenhuma execução é criada.
  Status: ✅ pilha própria. Com o runner gravado em nome de outra conta, o clique mostrou "Só quem disparou a
  etapa pode continuar, porque a sessão roda no runner e na assinatura dessa pessoa." e nenhuma execução nova
  apareceu em `run`.

- [x] **Runner removido ou offline**
  Com o runner revogado, offline ou sem login válido do Claude, o clique devolve
  `CARD_CONTINUE_RUNNER_UNAVAILABLE` e o toast mostra o motivo. O card continua `failed`, com "Continuar" e
  "Rodar de novo".
  Status: ✅ pilha própria. Runner inexistente: toast "O runner que guardou a sessão está offline ou foi removido.
  Inicie o runner ou rode de novo."; o card seguiu `failed` com os dois botões.

- [x] **A continuação fica presa ao runner**
  A execução criada tem `trigger: "continue"`, `requestedExecutor: "local"`, o `maxTurns` do board, o modelo da
  execução original e `continuation.runnerId`. Outro runner da mesma pessoa, livre, não a pega. Com o runner
  certo online e ocupado, ela espera a vaga em vez de fechar como `no_runner`; com o runner offline, fecha como
  `no_runner` depois da tolerância de 4 min, como qualquer execução local.
  Status: ✅ para a criação e o `no_runner` (pilha própria: execução `continue`, `local`, com
  `continuation.runnerId`, sessão e worktree; card em "Esperando runner"; fechou como `no_runner` ao fim da
  tolerância). ✅ unit para o filtro do `claim` (`runnerClaim`) e para o predicado `runner:<id>` da espera
  (teste novo em `orchestratorTick.test.ts`). 🔒 "livre da mesma pessoa não pega" com dois runners reais não foi
  medido.

- [ ] **O runner retoma a mesma conversa**
  O job traz `resume: { sessionId, worktreeId }`. O runner roda `claude -p "<instrução de continuação>" --resume <sessionId>`
  em `worktrees/<worktreeId>`, com o mesmo `--max-turns`, o `mcp.json` com o token novo e as mesmas permissões,
  sem rodar `environment.install` e sem recriar o worktree.
  Status: 🔒 parcial. ✅ unit (`session.test.ts`, `job.test.ts`, `runJob.test.ts` com o `stub-agent`: roda na pasta
  guardada, pula o `install`, remove tudo ao terminar bem). 🔒 `--resume` com o Claude real, o `--max-turns` da
  retomada e o sandbox ligado não foram medidos: exigem sessão real do Claude Code.

- [x] **Worktree que sumiu**
  Se a pasta não existe mais ou não está na branch do job, o runner fecha a etapa como falha com o texto "O
  worktree da sessão anterior não existe mais nesta máquina; rode a etapa de novo." no relatório. O card fica
  `failed`, sem "Continuar", com "Rodar de novo".
  Status: ✅ unit (`runJob.test.ts`: pasta ausente fecha com `error` e o texto esperado, sem chamar `get_card`).
  A parte "em outra branch" ficou como risco já registrado na revisão.

- [x] **Uma continuação por etapa**
  A continuação que bate de novo no `turn_limit` deixa o card `failed` com `continuations: 1`: "Continuar"
  aparece desabilitado com o motivo e a API recusa com `CARD_CONTINUE_LIMIT_REACHED`.
  Status: ✅ unit (`runJob.test.ts`, teste novo: a continuação que bate o limite marca a pasta de novo e manda
  `worktreeKept`; contrato `cardContinueRefusal`) e pilha própria para o botão desabilitado com o motivo.

- [x] **Sem repetição automática**
  Uma continuação que falha por `agent`, `no_runner`, `runner_lost`, `dispatch_failed` ou `timeout` não gera
  `retry` automático: o card fica `failed` para a pessoa decidir.
  Status: ✅ unit (`planCompletion` com `trigger: "continue"` devolve `next: null`) e pilha própria: a execução
  `continue` fechada como `no_runner` deixou o card `failed`, sem nova execução.

- [x] **Limpeza do worktree mantido**
  "Rodar de novo" ou a etapa seguinte do card na mesma máquina removem o worktree mantido antes de criar o novo
  (comportamento atual de `releaseBranchWorktrees`). Em qualquer outro caso, inclusive quando o card sai da etapa,
  o runner remove worktree e marca vencidos (72 h) no início do próximo job e ao iniciar.
  Status: ✅ unit. `leftovers.test.ts` cobre `sweepKeptWorktrees` com relógio injetado; `runJob.test.ts` cobre a
  remoção da pasta da mesma branch; o teste novo de `cli.test.ts` sobe o `start` de verdade e confirma que a
  pasta e a marca de 100 h somem e as de 1 h ficam. 🔒 O prazo de 72 h numa máquina real, com o relógio andando,
  não foi medido.

- [x] **Duplo clique**
  Clicar "Continuar" duas vezes cria uma execução só: a mutação ignora o segundo clique enquanto a primeira está
  pendente, e a API recusa a segunda com `CARD_RUN_ACTIVE`.
  Status: ✅ unit (`useStageRunDialogsContinue.test.tsx` e `planContinue` com `activeRunId`). Duplo clique real
  no navegador não foi tentado.

- [x] **Linha do tempo e métricas**
  O clique grava a ação `continue_stage` ("{login} continuou a etapa"). Nas métricas de fluxo ela conta como
  intervenção, na linha "Continuar". O `finish` com worktree mantido acrescenta à nota do runner a linha que diz
  que o worktree ficou na máquina.
  Status: ✅ pilha própria para a linha do tempo (o detalhe do card mostrou "qa-turn-owner continuou a etapa") e
  unit para as métricas (`flowMetrics.test.ts`). A nota do runner no `finish` só por unit.

---

# Roteiro de teste manual

Pré-requisitos: runner registrado e online no board, com Claude Code logado, e um board com
`limits.maxTurnsPerStage: 3` para forçar o limite. Use uma conta de QA, nunca a pessoal.

1. Dispare `/develop` num card. Resultado esperado: a etapa termina com "Falhou" e a razão "A sessão passou do
   limite de 3 turnos. Continuar retoma a sessão no runner …, de <login>".
2. No cartão, confira os dois botões: "Continuar" (primário) antes de "Rodar de novo". Repita em tema claro,
   escuro e com a janela em 390 px; os botões não podem quebrar nem sair do cartão.
3. Na máquina do runner, confira que `worktrees/<runId>` existe e que `kept/<runId>.json` tem `repoDir` e
   `keptAt`.
4. Clique em "Continuar". Esperado: toast "… vai continuar de onde parou", card em "Esperando runner" e depois
   "Executando" na mesma máquina. No log `logs/<runId>.jsonl` da nova execução, a sessão segue sem reler o plano.
5. Se a continuação concluir a etapa (`complete_stage`), a pasta e a marca somem. Se bater o limite de novo, o
   card volta a "Falhou" com "Continuar" desabilitado e a razão "Esta etapa já continuou uma vez".
6. Recusas: pare o runner e clique "Continuar" (esperado "O runner que guardou a sessão está offline…"); com
   outra conta com papel de disparo, clique (esperado "Só quem disparou a etapa pode continuar…").
7. Edite `keptAt` da marca para mais de 72 h atrás e inicie um job ou reinicie o runner: pasta e marca somem; o
   botão fica desabilitado com "O runner descarta a sessão guardada depois de 72 h".
8. Rode o mesmo roteiro com `sandbox.enabled: true` no `board.yml` e confirme que o `--resume` acha a sessão.
