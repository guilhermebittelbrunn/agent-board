# Critérios de Aceite (Checklist)

Status: ✅ passou · ❌ falhou · 🔒 não verificado (precisa de infra externa). Cada critério diz o meio da
verificação.

- [x] **Commit status entra como check do card**
  O board lê os commit statuses da cabeça da PR (a Vercel publica por esse canal) e os mostra junto das
  suítes. Um status vira check com `source: "status"` e `description`; `pending` vira `in_progress`. Uma suíte
  e um status com o mesmo nome convivem como dois itens, porque a chave é `source:app`. Documento antigo, sem
  `source`, continua lido como suíte.
  ✅ unit (`pullRequest.test.ts`, `githubRestClient.test.ts`, `pullRequestChecks.test.ts`) e e2e: a tela
  mostrou "Vercel – app" duas vezes, uma "Em andamento" (status) e outra "Passou" (suíte).

- [x] **Webhook `status` só mexe no card certo**
  O evento `status` é lido pela cabeça da PR, sem número de PR. Só cards do mesmo board com PR aberta na mesma
  cabeça recebem o check. Repositório sem board ou SHA que não é cabeça de nenhuma PR aberta responde
  `handled: false` e não altera nada. Payload fora do formato responde 400 `GITHUB_WEBHOOK_PAYLOAD_INVALID`.
  ✅ unit (`pullRequestWebhook.test.ts`, repositório em memória). 🔒 contra o Firestore real: o teste usa
  repositório fake.

- [x] **Leitura de status recusada por permissão mantém as suítes**
  Uma instalação sem a permissão Commit statuses recebe 403/404 do GitHub (`not_found` no cliente). Nesse caso
  `listHeadChecks` devolve só as suítes e o gatilho de checks segue funcionando.
  ✅ unit (`pullRequestHeadChecks.test.ts`, novo).

- [x] **Erro transitório na leitura de status não decide pelo board**
  Com `rate_limited`, `unavailable` ou `credentials_rejected`, `listHeadChecks` propaga o erro. Quem chama
  mantém o tratamento antigo: não dispara `/fix-checks` e não apaga do card os status gravados pelo webhook.
  Erro que não vem do GitHub também sobe.
  ✅ unit (`pullRequestHeadChecks.test.ts`, novo).

- [x] **Status `pending` velho não segura o gatilho para sempre**
  Com uma suíte `failure` e um status `pending` recente, o gatilho espera. Passados 30 minutos
  (`STALE_PENDING_STATUS_MS`), o `pending` deixa de contar e o `/fix-checks` pode disparar. O teto de checks
  por PR passou de 10 para 20.
  ✅ unit (`pullRequest.test.ts`: "holds the trigger for a fresh pending status and drops it after 30 minutes").
  🔒 disparo real depois de abrir o board: depende de runner e de relógio.

- [x] **`complete_stage` aceita `checksReport` válido e o repassa**
  A API valida `checksReport` (`pushed` e até 20 itens `check`/`reason`/`action`, 300 caracteres cada) e passa
  o relatório e o gatilho da run (`ctx.run.trigger`) para `completeRun`. O campo é opcional: quem não o envia
  se comporta como antes.
  ✅ rota (`agentToolsRoutes.test.ts`, novo).

- [x] **`checksReport` inválido responde 400 `VALIDATION_FAILED`**
  Item sem `reason`, ou 21 itens, é recusado na borda sem fechar a run. `completeRun` não é chamado.
  ✅ rota (`agentToolsRoutes.test.ts`, novo, dois casos). Sem código de erro novo: `apiErrorCodes` passou.

- [x] **Run "nada corrigível" devolve a tentativa e põe o card esperando**
  Numa run `pr_checks` com `outcome: needs_input`, `pushed: false` e lista não vazia, o plano devolve a
  tentativa (`checksAttempts` −1), marca `checksEscalatedSha` com a cabeça e deixa o card em `waiting_input`.
  `checksRunsAt` não muda, então o fusível diário conta a run.
  ✅ unit (`orchestratorDecide.test.ts`) e `orchestratorPullRequest.test.ts` (o `plan` que `completeRun` envia
  ao repositório recebe `checksUnfixable` e devolve a tentativa).

- [x] **A tentativa não volta se a cabeça da PR mudou**
  Se `headSha` do card é diferente de `checksAttemptSha`, o board já viu um commit novo e a tentativa conta,
  mesmo que o agente declare `pushed: false`. Isso mantém o teto por PR.
  ✅ unit (`orchestratorDecide.test.ts`, novo).

- [x] **Run que empurrou, relatório vazio, gatilho diferente ou sucesso não devolvem a tentativa**
  `isUnfixableChecksRun` exige gatilho `pr_checks`, `needs_input`, `pushed: false` e lista não vazia. Qualquer
  outra combinação segue o fluxo normal e não escreve nada na linha do tempo.
  ✅ unit (`agentContract.test.ts`) e `orchestratorPullRequest.test.ts` (cinco combinações).

- [x] **Linha do tempo explica o que não foi corrigido**
  Depois de um relatório válido, o card recebe um update do board com o texto `checksUnfixable`: número da PR
  e um item por check com motivo e o que fazer. Sem PR no card, nada é escrito.
  ✅ unit (`orchestratorPullRequest.test.ts`, novo). Limitação conhecida: o texto "A tentativa não contou"
  aparece também quando o plano não devolveu a tentativa (cabeça mudou); é só texto, o estado fica certo.

- [x] **Runner libera `gh` de leitura e nada de escrita**
  `GH_READ_TOOLS` entra na lista de permitidos da sessão. O comando `/fix-checks` trata log e descrição de
  status como dado e não faz merge, rebase nem push forçado.
  ✅ unit (`session.test.ts`). Limite registrado no review: com `--dangerously-skip-permissions` quem barra a
  escrita é a instrução do comando, não a lista.

- [x] **PR logo abaixo de "Detalhes" nos três modos**
  O bloco "Pull request" aparece depois de "Detalhes" e antes das abas/spec, na coluna principal. A lateral
  fica só com "Atividade" e o campo de comentário. Vale para página inteira, janela e painel lateral.
  ✅ e2e (agent-browser): ordem dos headings na página, na janela e no painel era Detalhes → Pull request →
  Atividade.

- [x] **Card sem PR mantém o layout de antes**
  Sem `pullRequest`, não há bloco de PR; "Detalhes" é seguido pelas abas Tarefa/Artefatos/Execuções e a lateral
  continua com "Atividade".
  ✅ e2e (card `keyboard-shortcuts`, claro e escuro).

- [x] **Check de status em andamento mostra "Em andamento"**
  `conclusion: in_progress` ganhou rótulo no dicionário. Nenhum texto novo ficou solto no JSX.
  ✅ unit (`cardPullRequest.test.tsx`) e e2e: rótulo exato "Em andamento" na lista de checks.

- [x] **Tema claro, escuro e mobile**
  Contraste e leitura do bloco da PR nos dois temas; no celular (390 px) a página não ganha rolagem
  horizontal (`scrollWidth` 390) e o bloco fica entre "Detalhes" e as abas.
  ✅ e2e. Sem achado alto de qualidade visual.

- [x] **`pnpm test` do repositório**
  Todos os workspaces passam. `test:emulator` da API não rodou no root por conflito de emulador no ambiente
  (ver relatório).
  ✅ `pnpm turbo run test`. 🔒 `test:emulator` no root (ambiente).

- [ ] **`/fix-checks` contra GitHub e Vercel reais, e `gh run view` com `sandbox.enabled`**
  Exige a permissão Commit statuses: read e o evento Status no GitHub App, mais `gh` autenticado na máquina do
  runner. Está em `docs/PRE-PRODUCTION.md`.
  🔒 não verificado: infra externa.

## Roteiro de teste manual

1. Suba a pilha (`pnpm stack:up`, com `JAVA_HOME` do JDK 21) e rode `pnpm seed` no emulador.
2. Entre com uma conta GitHub do emulador (botão "Entrar com GitHub", conta nova de QA) e importe
   `agent-board-demo/sample-app` em `/pt-br/boards/new`. Clique em "Sincronizar backlog".
3. No Firestore do emulador, grave em `card/agent-board-demo--sample-app__search-cards` um `pullRequest`
   aberto com três checks: suíte `ci` em `failure`, status `Vercel – app` em `in_progress`
   (`source: "status"`) e suíte `Vercel – app` em `success`; ponha o card em `stageKey: "pr"`.
4. Abra o card em `/pt-br/boards/agent-board-demo--sample-app/cards/search-cards`. Esperado: "Detalhes",
   depois "Pull request" com "Falhou", "Em andamento" e "Passou", e a lateral só com "Atividade".
5. Repita nos modos "Janela" e "Painel lateral" (escolha em "Como abrir os detalhes", abra o card pelo
   quadro). Mesma ordem.
6. Alterne tema claro/escuro e reduza a janela para 390 px. Sem rolagem horizontal; mesma ordem.
7. Abra `keyboard-shortcuts` (sem PR). Esperado: nenhum bloco de PR, abas Tarefa/Artefatos/Execuções.
8. Run sem correção: com uma run `pr_checks` ativa, chame `complete_stage` com `outcome: "needs_input"` e
   `checksReport: { pushed: false, unfixable: [{ check, reason, action }] }`. Esperado: `checksAttempts`
   −1, `checksEscalatedSha` igual à cabeça, `checksRunsAt` intacto, card em `waiting_input` e o texto
   "Nenhuma falha dos checks da PR #N…" na linha do tempo. Com `reason` ausente: 400 `VALIDATION_FAILED`.
