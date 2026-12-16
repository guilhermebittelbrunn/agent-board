# Critérios de Aceite (Checklist)

- [x] **O merge guarda o sha do commit de merge**
  Quando a PR do card é mergeada no GitHub, pelo botão do board ou detectada pelo sync, `pullRequest.mergeCommitSha` recebe o sha do commit de merge e não o `headSha`. No merge pelo botão, o webhook que chega depois não troca o `closedByLogin` e só preenche o sha se ele ainda faltar. PR fechada sem merge fica com `mergeCommitSha` nulo, e a adoção de uma PR que já estava mergeada também guarda o sha. O campo `sha` da resposta real de `PUT .../merge` não foi medido (sem GitHub real).

- [x] **Falha na base grava o aviso no card**
  Uma `check_suite` concluída em `failure`, `timed_out` ou `startup_failure`, sem PR associada, na `baseBranch` do board e com `head_sha` igual ao `mergeCommitSha` de um card mergeado há menos de 24 horas grava `baseCheckFailure` com nome, app, conclusão, link e horário. O card ganha um evento na linha do tempo com o nome do check como link, e a resposta do webhook é `handled: true`. O link é montado no servidor com o `full_name` do repositório e o `head_sha`, não vem do payload.

- [x] **Verde e cancelado não mudam o card**
  Uma suite `success`, `neutral`, `skipped` ou `cancelled` no commit de merge não escreve nada no card, não cria evento e não notifica, e a resposta é `handled: false`. O card continua em acompanhamento até a primeira falha ou até 24 horas depois do merge, então uma falha posterior no mesmo sha ainda é registrada.

- [x] **O acompanhamento termina em 24 horas ou na primeira falha**
  Uma suite que falha mais de 24 horas depois de `pullRequest.closedAt` é ignorada, assim como uma suite com sha que nenhum card guardou. Depois da primeira falha gravada, outra suite com falha no mesmo sha, com outro `check_suite.id` e outro `timed_out`, não troca o registro, não cria evento e não notifica de novo. O limite exato de 24h e 24h+1ms está no teste do contrato.

- [x] **Entrega repetida é idempotente**
  O mesmo webhook entregue duas vezes (mesmo `x-github-delivery`) responde `repeated: true` na segunda e não grava nada. Uma entrega nova para o mesmo sha também não grava, porque a checagem repete dentro da transação de `updatePullRequest`. O resultado é um evento e uma notificação, com `dedupeKey` `<cardId>_<sha>`.

- [x] **Push em outra branch não lê o board**
  Uma suite sem PR em branch que não é a base (a branch de um card antes de abrir PR) não consulta os cards e responde `handled: false`. Suite sem `head_branch` também é ignorada. Uma suite que chega com `pull_requests` preenchido por outra PR aberta (PR de release a partir da base) segue o caminho da PR aberta e o card mergeado não recebe o aviso; o comportamento está documentado por teste e continua como decisão em aberto.

- [x] **Selo no board e no detalhe**
  O card com `baseCheckFailure` mostra o selo "CI da base falhou" na variante `destructive`, também em Concluído, onde antes nenhum selo de status aparecia. No detalhe, o bloco "CI da base" fica dentro do cartão "Pull request", acima da PR, com texto, link do check em nova aba e botão. Sem falha o bloco não aparece, e cards concluídos sem `mergeCommitSha` (antigos) abrem sem erro.

- [x] **Notificação para quem disparou a última etapa**
  A falha notifica só quem disparou a última run do card, respeitando a preferência `base_checks_failed`, ligada por padrão. Sem última run, notifica quem abriu a PR (`dispatchAs`). Com a preferência desligada, o evento da linha do tempo continua sendo escrito, mas nenhuma notificação nova é criada. O texto do corpo cita a PR, o card, o check e o board, sem atribuir o CI ao card.

- [x] **Abrir card de correção**
  O botão abre o diálogo de rascunho preenchido com o título e o slug do card de origem, o número da PR, a base, o nome e o link do check. Nada é criado até a pessoa enviar; ao enviar, o rascunho aparece em Rascunhos e a tela vai para o card novo, sem disparar etapa. O texto pré-preenchido não lê, não grava e não apaga o rascunho guardado do diálogo normal, nem pelo botão "Descartar rascunho". Os erros `RUN_NO_CREDENTIAL_FOR_STAGE` e `RUN_EXECUTOR_UNAVAILABLE` são do fluxo existente de rascunho e não foram provocados aqui.

- [x] **Permissão do botão**
  Sem papel efetivo `trigger` ou sem executor no board, o botão não aparece e o link do check continua visível. A API recusa a criação do rascunho mesmo por chamada direta, porque a rota usa `requireBoardApi("trigger")`. A chamada direta não foi feita aqui; o executor nulo está só em teste de componente.

- [x] **Cards antigos**
  Cards mergeados antes da entrega não têm `mergeCommitSha`, não casam com nenhuma suite e continuam abrindo sem erro. Documento antigo lê `mergeCommitSha` e `baseCheckFailure` como `null` no mapper.

- [x] **Tema e responsivo**
  Selo e bloco ficam legíveis em claro e escuro, com contraste de texto acima de 4,5:1, e em 390px não há rolagem horizontal da página. O botão e o link quebram linha sem cortar texto.

- [x] **Preferência de notificação**
  A tela da conta lista "CI da base falhou depois do merge" com o interruptor ligado por padrão. Desligar e salvar persiste `base_checks_failed: false` no perfil e a escolha volta igual depois de recarregar a página.

## Roteiro de teste manual

1. Suba a pilha (`pnpm stack:up`) e entre por "Entrar com GitHub" no emulador com uma conta nova. Importe `agent-board-demo/sample-app` e use "Sincronizar backlog".
2. Leve um card para Concluído com PR mergeada (grave `pullRequest.state: "merged"`, `closedAt` recente e `mergeCommitSha` no emulador). Esperado: card sem selo e sem bloco "CI da base".
3. Envie uma `check_suite` assinada com `GITHUB_WEBHOOK_SECRET`, `action: completed`, `conclusion: success`, `head_branch` igual à base, `pull_requests: []` e `head_sha` igual ao `mergeCommitSha`. Esperado: `handled: false`, card igual.
4. Repita com `conclusion: failure`. Esperado: `handled: true`, selo vermelho "CI da base falhou" no card em Concluído, evento na linha do tempo e uma notificação no sino com o texto "Depois do merge da PR #N de <card>, o CI da base falhou (<check>), no board <board>."
5. Reenvie o mesmo `x-github-delivery`. Esperado: `repeated: true`. Envie outra entrega com outro `check_suite.id` no mesmo sha. Esperado: `handled: false` e nenhum evento novo.
6. No detalhe do card, confira o bloco "CI da base" dentro do cartão da PR e abra "Ver CI no GitHub" (nova aba).
7. Em "Nova tarefa" digite um texto e cancele. No detalhe do card clique "Abrir card de correção", confira o texto preenchido, crie. Esperado: card novo em Rascunhos, navegação para ele, e o texto digitado no passo anterior ainda no diálogo "Nova tarefa".
8. Entre com um login com permissão `read` no repositório (`qa-reader`, no emulador) como membro do board. Esperado: bloco e link visíveis, botão ausente.
9. Em Minha conta, Notificações, desligue "CI da base falhou depois do merge", salve, e envie uma falha num segundo card mergeado. Esperado: evento na linha do tempo e nenhuma notificação nova.
10. Repita os passos 4, 6 e 7 em tema claro, escuro e viewport de 390px.
11. Manual, com GitHub real: faça o merge pelo botão do board e confira que `mergeCommitSha` fica com o `sha` devolvido pelo GitHub. Sem GitHub App no ambiente, este passo não foi feito.
