# Critérios de Aceite (Checklist)

Legenda: ✅ verificado, ❌ falhou, 🔒 não verificado (motivo no texto). O meio de cada verificação vem no fim
do critério: `unit`, `hook`, `rota`, `e2e` (app e API reais no emulador, dirigidos pelo `agent-browser` e por
`curl` com token do emulador) ou `leitura`. Evidência em palavras no `report.md`.

- [x] ✅ **Sync aponta spec entregue e não arquivada**
  Com um card em Concluído cuja PR foi mergeada e cuja spec continua no índice com status diferente do
  `doneStatus`, "Sincronizar backlog" grava a spec em `backlogSync.suspects`, e o aviso mostra o slug e os cards
  que ela bloqueia (os que têm `dependency_pending` daquele slug). PR fechada sem merge, card órfão, spec já
  `done` e spec fora do índice não entram. A lista para em 50 e cada suspeita lista até 10 cards; o total real
  vai em `suspectTotal` e o aviso diz quantas faltam.
  Meio: e2e para o caso positivo (`slack-alerts` bloqueando `cycle-alerts`, 1 suspeita); unit e rota para as
  exclusões e os tetos (`backlogAudit.test.ts` do contrato, `boardCardsRoutes.test.ts`).

- [x] ✅ **Sync continua igual sem suspeitas**
  Sem suspeitas o sync responde e grava como antes, com `suspects: []` e `suspectTotal: 0`, e o aviso não
  aparece. Um board sincronizado antes desta mudança lê `[]` e `0` sem erro, e o toast usa o texto antigo.
  Meio: e2e (o primeiro sync da amostra, antes de qualquer card chegar a Concluído com PR mergeada, não mostrou
  o aviso); unit do mapper (`boardMapper.test.ts`, sync antigo) e do hook.

- [x] ✅ **Contagem no toast do sync**
  Com suspeitas, o toast acrescenta quantas specs parecem entregues sem arquivamento, no singular com uma e no
  plural com mais de uma. Com zero, o texto é o de hoje.
  Meio: e2e para o singular ("Backlog sincronizado: 0 criados, 1 atualizados, 0 órfãos. 1 spec parece entregue
  e não foi arquivada."); hook para singular e plural (teste novo em `useBoardCardCrud.test.tsx`).

- [x] ✅ **Aviso só para quem prioriza**
  `viewer` não vê o aviso; `operator` e acima veem. Sem `trigger`, o aviso aparece sem o botão e com o motivo.
  Meio: e2e com `qa-reader` (convidado como `maintainer`, mas `read` no GitHub, então papel efetivo `viewer`):
  sem aviso e sem botão de sincronizar. O "sem `trigger`, com motivo" é unit (`backlogAuditNotice.test.tsx`);
  `operator` não foi percorrido na tela.

- [x] ✅ **Disparo cria a auditoria**
  `POST /boards/[id]/backlog-audit` de quem tem `trigger`, com executor disponível, cria a auditoria `queued`,
  uma run `kind: "audit"` com `trigger: "backlog_audit"` e a branch `specs/backlog-audit-<AAAA-MM-DD>-<8 do id>`
  e responde 201. A confirmação explica que a auditoria usa a assinatura de quem dispara e termina numa PR. O
  segundo pedido seguido recebe 409.
  Meio: e2e. O clique abriu o diálogo "Auditar o backlog?" e a auditoria foi para "na fila", "rodando" e "PR
  aberta". Um runner de teste registrado por `curl` pegou a run (`kind: "audit"`, `slug` vazio, branch
  `specs/backlog-audit-2026-12-07-mm4RXWMZ`). Clique duplo na interface não foi repetido; o segundo `POST`
  seguido foi por `curl` (409).

- [x] ✅ **Uma auditoria por board**
  Com auditoria `queued`, `running` ou `pr_open`, o `POST` responde 409 `BACKLOG_AUDIT_ALREADY_ACTIVE` e o aviso
  mostra o estado da que existe. A checagem roda na transação, então dois pedidos simultâneos não criam duas.
  Uma auditoria `finished` ou `failed` não segura a próxima.
  Meio: e2e para o 409 com a PR aberta e para o novo `POST` aceito depois do merge. A simultaneidade dentro da
  transação é unit (`runRepositoryBacklogAudit.test.ts`); o emulador não foi forçado a corrida.

- [x] ✅ **Sem executor, nada é criado**
  Sem runner local online o `POST` responde 503 `RUN_EXECUTOR_UNAVAILABLE` e nenhum documento é gravado. Se
  `specAuthoring.runners` não aceita `local`, responde 409 `RUN_NO_CREDENTIAL_FOR_STAGE`. Na tela, com
  `board.executor` nulo ou `cloud`, o botão fica desabilitado com o motivo e o link para registrar runner; com
  o executor falso do emulador o botão fica habilitado.
  Meio: e2e para o botão habilitado com o executor falso; rota e unit para 503, 409 e os dois casos de botão
  desabilitado (`backlogAuditRoute.test.ts`, `executorRefusal.test.ts` novo, `backlogAuditNotice.test.tsx` com o
  caso `fake` novo). O 503 não foi provocado no emulador.

- [x] ✅ **Kit antigo é recusado**
  Se o comando de `specAuthoring` não existe na branch base ou não tem `<!-- board-mode:backlog-audit -->`, o
  `POST` responde 422 `BACKLOG_AUDIT_KIT_OUTDATED` antes de enfileirar, e o toast diz para atualizar a seção de
  modo board do `/spec` com a do kit. Backlog `manual` responde 409 `BOARD_BACKLOG_SOURCE_MANUAL`.
  Meio: e2e para o arquivo ausente (o `specAuthoring.command` do board foi trocado para `/legado` no
  Firestore do emulador): 422 e toast "O comando /spec deste repositório ainda não sabe auditar pelo board...".
  Arquivo presente sem marcador e backlog `manual` são rota (`backlogAuditRoute.test.ts`).

- [x] ✅ **Runner antigo encerra a auditoria com motivo**
  Um runner que não relata `audit` não pega a run; ela termina `failed` com `endReason: runner_outdated`, e o
  aviso diz que o runner precisa ser atualizado. O botão volta a ficar disponível.
  Meio: unit (`runnerJob.test.ts`, `orchestratorTick`, `backlogAuditNotice.test.tsx`). Não foi reproduzido no
  emulador.

- [ ] 🔒 **Runner roda na branch da auditoria**
  O job de auditoria cria o worktree na branch da auditoria a partir da base, roda `/spec --sync --board
  <auditId>`, permite `git add`, `git mv`, `git commit` e push só daquela branch, nega web e mantém a recusa de
  commit e push em branch protegida e de envio forçado.
  Meio: unit do runner (`session.test.ts`, `protectedBranchHook.test.ts`, `api.test.ts`) e o payload do job
  conferido no e2e. O worktree real, o push e a sessão do `claude -p` ficam 🔒: pedem runner, Claude e GitHub
  reais. A restrição de push no modo `skip` segue como decisão em aberto do review.

- [x] ✅ **PR aberta pelo board**
  Quando a sessão fecha com `success` depois de dar push, a API abre a PR pronta para revisão da branch da
  auditoria para a base, com o relatório no corpo, grava `pr_open` com número e link, e o aviso mostra "PR #n
  aberta" e "Ver relatório". Se já houver PR aberta para a branch, ela é adotada em vez de criar outra.
  Meio: e2e com o executor falso (PR #8244, "Abrir PR #8244", diálogo "Relatório da auditoria" com o texto do
  relatório). Adoção de PR existente é unit (`backlogAuditPullRequest.test.ts`). O caminho do agente real
  (`complete_stage` no token) só tem unit.

- [x] ✅ **Nada a arquivar**
  Se a sessão termina com `success` sem push, a abertura recebe 422 sem PR existente e a auditoria fica
  `finished` sem PR; o aviso diz que nada foi arquivado e mostra o relatório.
  Meio: unit (`backlogAuditPullRequest.test.ts`, `backlogAuditNotice.test.tsx`).

- [x] ✅ **Falhas da auditoria**
  `outcome` diferente de `success`, prazo esgotado ou runner perdido deixam a auditoria `failed` com o motivo;
  falha do GitHub ao abrir a PR deixa `failed` com `pullRequestError`. Em todos os casos a trava solta, e um
  `complete_stage` repetido responde `ignored`.
  Meio: unit (`backlogAuditRun.test.ts`, `runRepositoryBacklogAudit.test.ts`).

- [x] ✅ **Trava solta quando a PR fecha**
  Com a PR mergeada ou fechada no GitHub, o próximo `GET` (no máximo um por minuto) ou o próximo `POST` grava
  `finished` e libera nova auditoria. O aviso mostra "PR mergeada, sincronize o backlog" até o próximo sync.
  Meio: e2e. A PR da auditoria foi mergeada no cliente falso de GitHub; um `GET` imediato ainda devolveu
  `pr_open`, um `GET` 62 s depois devolveu `finished` com PR `merged`, e o `POST` seguinte respondeu 201. O texto
  "PR mergeada" no aviso é unit; não foi visto na tela.

- [x] ✅ **Agente da auditoria só fecha a etapa**
  O token da run de auditoria aceita só `complete_stage` com `cardId` igual ao id da auditoria e `stage`
  `spec`; outras ferramentas respondem 501 `AGENT_TOOL_NOT_AVAILABLE`, id trocado 403. Auditoria apagada
  responde 404 `BACKLOG_AUDIT_NOT_FOUND`.
  Meio: rota e unit (`auditTools.test.ts`, `agentToolsRoutes.test.ts`, `mcpRoute.test.ts`). Não foi chamado com
  token real no emulador.

- [x] ✅ **Comando e kit sabem auditar**
  A seção de modo board do `/spec`, aqui e no kit, traz o caso `--sync --board <id>`: sem perguntas, sem
  `get_card`, commit e push só na branch da execução, nada de `approved` nem `rejected`, o que precisa de
  decisão vai no relatório. A regra do modo board cita a exceção no §1.
  Meio: leitura de `.claude/commands/spec.md`, `kit/commands/spec.md` (marcador presente nos dois) e do §1 de
  `.claude/rules/board-mode.md`. Se o comando se comporta assim numa sessão real é 🔒, junto com o critério do
  runner.

- [ ] 🔒 **Arquivamento idempotente**
  Spec já arquivada pela base (fora de `specs/features/` e presente em `docs/features/<slug>/spec.md` com o
  mesmo `id`) é pulada pela auditoria e pelo fechamento, e "Entregues" fica com uma linha só. A auditoria traz a
  base antes do commit, então uma PR de card mergeada durante a execução não gera um segundo movimento.
  Meio: só dá para exercitar com a sessão real do `claude -p` sobre um repositório de verdade. O texto do passo
  0 da `spec-audit` e da seção do `/spec` foi lido, não executado.

- [x] ✅ **Tema e responsivo**
  O aviso, a confirmação e o relatório funcionam em light, dark e 390 px, sem rolagem horizontal, com slugs
  quebrando e foco visível nos links e botões.
  Meio: e2e. Aviso em dark e light a 1280 px e a 390 px: a página a 390 px mede 375 de largura de conteúdo, sem
  rolagem horizontal; contraste do texto do aviso de 6,0:1 a 17,9:1 em light e de 7,0:1 a 16,0:1 em dark; o
  link `cycle-alerts` mostra anel de foco de 2 px por teclado. Ressalva: o título do aviso usa `line-clamp-1`, e
  a frase no plural ("3 specs parecem entregues e não foram arquivadas") é cortada a 390 px (achado médio no
  `report.md`). Slug longo com `break-all` foi lido no código, não medido na tela.

## Roteiro de teste manual

Pré-requisito: `pnpm emulators`, `pnpm seed`, `pnpm dev`; entre com "Entrar com GitHub" no popup do emulador
usando o screen name `qa-audit-admin` (e-mail `qa-backlog-audit@example.com`). Importe `agent-board-demo/sample-app`
em "Novo board".

1. **Aviso de suspeita.** No quadro, clique "Sincronizar backlog". Esperado: toast sem menção a suspeitas e sem
   aviso de auditoria. Leve o card `slack-alerts` a Concluído com a PR mergeada (no emulador, edite o card no
   Firestore: `lane: "done"` e `pullRequest.state: "merged"`) e sincronize de novo. Esperado: toast "... 1 spec
   parece entregue e não foi arquivada." e o aviso "1 spec parece entregue e não foi arquivada" com
   `slack-alerts · bloqueia cycle-alerts` (link) e o botão "Auditar backlog".
2. **Auditoria com executor falso.** Clique "Auditar backlog" e "Auditar". Esperado, em sequência: "Auditoria na
   fila", "Auditoria rodando no seu runner" e, depois de uns 3 s e de uma leitura do quadro, "A auditoria abriu a
   PR #n" com "Abrir PR #n" e "Ver relatório". O relatório abre num diálogo com o texto da execução de teste.
3. **Segunda auditoria.** Com a PR aberta, o botão some. `POST /boards/<id>/backlog-audit` com a sessão responde
   409 `BACKLOG_AUDIT_ALREADY_ACTIVE`.
4. **Kit antigo.** Em outro board (ou apontando `specAuthoring.command` para um comando que o repositório não
   tem), clique "Auditar backlog". Esperado: toast "O comando /spec deste repositório ainda não sabe auditar pelo
   board..." e nenhuma auditoria criada.
5. **Papel.** Entre como `qa-reader` (convidado no board). Esperado: nenhum aviso, nenhum botão de sincronizar;
   `POST` direto responde 403 `BOARD_ROLE_INSUFFICIENT`, e sem sessão responde 401 `AUTH_INVALID_TOKEN`.
6. **Runners durante a auditoria.** Com um runner (real ou registrado por `curl`) segurando uma auditoria,
   abra o popover "Runners" no cabeçalho. Esperado: link "Rodando a auditoria do backlog" para o quadro. Em
   "Minhas credenciais" > Runners: "Ocupado com a auditoria do backlog". O popover atualiza a cada 15 s.
7. **Merge libera a trava.** Mergeie a PR da auditoria e espere 1 min. O `GET /boards/<id>/backlog-audit`
   devolve `status: "finished"` e a PR `merged`; um `POST` novo responde 201.
8. **Tema e 390 px.** Repita 1, 2 e 6 em light e dark e com a janela em 390 px. Esperado: sem rolagem horizontal
   da página, foco visível ao navegar por Tab, título do aviso legível (ver achado do título cortado no plural).
9. **Runner real (🔒).** Com runner e GitHub App reais: dispare a auditoria, confira o worktree em
   `specs/backlog-audit-AAAA-MM-DD-xxxxxxxx`, o push criando a branch, a PR aberta pelo board, e o aviso
   sumindo depois do merge e de um novo sync.
