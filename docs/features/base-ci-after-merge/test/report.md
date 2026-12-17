# Relatório de teste: CI da base depois do merge

Branch: `feat/base-ci-after-merge` (não protegida). O `review` estava `done` no `STATE.md` e os commits da
feature existem, então o gate anterior está fechado.

## Resultado

Sem defeito de código. Todos os critérios foram medidos no emulador ou em teste, exceto o merge pelo botão
contra o GitHub real, que fica 🔒 por falta de GitHub App. Três testes novos fecharam lacunas herdadas do
review. O `pnpm test` da raiz falhou só em `api#test:emulator`, por causa de um emulador de outro processo
na porta 8080 (falha de ambiente, não de código); a mesma suíte passou em pilha própria.

## Cobertura: comandos e números

| Comando | Arquivos | Testes | Resultado |
|---------|----------|--------|-----------|
| `pnpm --filter app test` (depois dos testes novos) | 213 | 1873 | pass |
| `pnpm --filter api test` (antes dos testes novos) | 178 | 2458 | pass |
| `pnpm --filter @repo/kanban-contract test` | 39 | 798 | pass |
| `pnpm --filter @repo/internationalization test` | 4 | 33 | pass |
| `pnpm --filter @repo/sdk test` | 3 | 16 | pass |
| `pnpm --filter api test apiErrorCodes` | 1 | 2 | pass (nenhum `error.code` novo) |
| `pnpm --filter app\|api\|@repo/kanban-contract typecheck` | - | - | 0 erros |
| `pnpm check` | 1551 | - | sem erro (depois de extrair `RELEASE_PR_NUMBER` num teste novo) |
| `pnpm test` (raiz, sem `--force`; o turbo reexecutou as 14 tarefas porque o código mudou) | 14 tarefas | api 2461, app 1873, contract 798, runner 417, auth 211, design-system 171, demais pass | 12 de 14 tarefas ok; falhou `api#test:emulator` |
| `pnpm stack:run pnpm --filter api test:emulator` | 18 | 205 | pass |

`api#test:emulator` na raiz parou com "The Firestore and Storage emulators must be either both running or
both stopped": havia um `java` do Firestore (pid de outro processo, fora da minha pilha) em `localhost:8080`
e nada em 9199. Não matei o processo. Rodei a suíte na pilha própria do `stack:run`, com JDK 21 em
`JAVA_HOME=/opt/homebrew/opt/openjdk@21`, e passou. Sem `--force`.

## Testes criados (nível barato, sem emulador)

| Arquivo | Teste | O que prova |
|---------|-------|-------------|
| `apps/api/__tests__/pullRequestWebhook.test.ts` | does not reach the merged card when an open pull request lists the suite | suite da base com `pull_requests` preenchido segue o caminho da PR: `handled: false`, sem evento, sem notificação (documenta o achado 🟡 do review) |
| `apps/api/__tests__/pullRequestWebhook.test.ts` | ignores a suite that names no branch | suite sem `head_branch` não toca o card mergeado |
| `apps/api/__tests__/pullRequestSync.test.ts` | keeps the merge commit of a branch pull request that was already merged | a adoção de PR já mergeada grava `mergeCommitSha` |
| `apps/app/__tests__/notificationCopy.test.ts` | nomeia a PR, o card e o check sem atribuir o CI ao card | corpo novo da notificação cita PR, card, check e board, não diz "falhou na base", nível `error` |

Contagens: api 2458 → 2461 (dois do webhook, um do sync) e app 1872 → 1873 (`notificationCopy`). Nenhum teste da faixa cara: não há consulta, índice nem regra do Firestore novos. A
idempotência na transação real foi medida no passo e2e, pelo emulador, sem criar `.test.ts` com emulador.

### Rotas e módulos tocados sem teste novo

- `pull-request-base-checks.ts` (lib): coberta por `pullRequestWebhook.test.ts` (grava uma vez, verde não
  grava, outra branch não lê cards, sha diferente, mais de 24h) e `boardNotifications.test.ts`
  (destinatário `triggeredBy`, fallback `dispatchAs`). Um arquivo isolado repetiria os mesmos casos.
- `card.mapper.ts`: `cardMapper.test.ts` já cobre ida e volta e documento antigo.
- `github-rest-client.ts` e `github-fake-client.ts`: `githubRestClient.test.ts` cobre `mergeCommitSha` só
  para PR mergeada e o `sha` do merge.
- `pull-request-actions.ts`: `pullRequestActions.test.ts` guarda o `sha` da resposta simulada.
- `CardBaseChecksFailure.tsx`, `BoardCardItem.tsx`, `NewSpecDialog.tsx`: `cardBaseChecksFailure.test.tsx` e
  `boardCardItem.test.tsx` cobrem render, papel e executor.
- `packages/kanban-contract/src/pullRequest.ts`: `pullRequest.test.ts` cobre os limites de 24h.
- Rota `POST /boards/[id]/drafts`: o diff não a tocou; `specDraftRoutes.test.ts` existe e a rota usa
  `requireBoardApi("trigger")`.

## Verificar no `/test`: veredito de cada item

1. **Selo "CI da base falhou" em Concluído, claro, escuro e 390px.** Confirmado. Board desktop escuro
   (`01-board-escuro.png`): Concluído tem "Tema escuro" com selo vermelho "CI da base falhou" e os outros
   três cards sem selo. Board mobile claro (`07-board-mobile-claro.png`): mesmo selo, sem rolagem
   horizontal (`scrollWidth` 375 contra `innerWidth` 390). Contraste medido do selo: 5,25:1 no claro
   (texto rgb 194,0,18 sobre 248,229,231) e 5,56:1 no escuro (250,104,99 sobre 44,29,27).
2. **Posição e aparência do bloco, link em nova aba.** Confirmado. O bloco fica dentro do cartão "Pull
   request", acima da linha "#11 feat: dark-theme", sem card dentro de card. O link tem
   `href=https://github.com/agent-board-demo/sample-app/commit/<sha>/checks?check_suite_id=777`,
   `target=_blank`, `rel=noreferrer`. O handoff pedia conferir a posição: ela difere do plano ("no topo")
   só por estar abaixo do título do cartão, como o handoff já avisava.
3. **"Abrir card de correção".** Confirmado. O diálogo "Nova tarefa" abre com "Corrigir o CI de main que
   quebrou depois do merge de Tema escuro (dark-theme, PR #11). Check que falhou: CI <url>". "Criar" leva
   para `/cards/corrigir-o-ci-de-main`, em Rascunhos, "Tarefa pronta", nenhuma etapa disparada. O rascunho
   guardado no navegador (`agent-board:new-task-draft:<board>` = "meu rascunho pessoal") ficou igual antes
   e depois do fluxo, inclusive depois de clicar "Descartar rascunho" no diálogo preenchido, que só limpou
   o texto do diálogo.
4. **Papel `read` e board sem executor.** Papel: confirmado. Com `qa-reader` (membro `operator`, permissão
   `read` no GitHub, papel efetivo `viewer`), o detalhe mostra o bloco e o link e não mostra o botão
   (`12-leitor-escuro.png`). Executor nulo: 🔒 não verificado em tela (o emulador sempre tem executor); fica
   no teste de componente. Mudar o papel do dono para `viewer` no Firestore não funcionou como simulação,
   porque o dono do board segue com papel de dono.
5. **Notificação no sino, só para quem disparou.** Parcial. O sino do dono mostra "CI da base falhou" com
   ícone de erro e o corpo novo: "Depois do merge da PR #11 de Tema escuro, o CI da base falhou (CI), no
   board sample-app." (`10-sino-escuro.png`). Os cards do teste não tinham `lastRun`, então o destinatário
   saiu do fallback `dispatchAs`; o caminho `triggeredBy` e a exclusão dos demais membros ficam só nos
   testes de `boardNotifications`. Com a preferência desligada (confirmada em `preferences.notifications`
   no Firestore), uma falha nova gravou o evento e não criou notificação (contagem ficou em 2).
6. **Entrega repetida.** Confirmado contra o Firestore do emulador. Mesmo `x-github-delivery`: resposta
   `{"handled":false,"repeated":true}`. Outra entrega no mesmo sha com `timed_out` e outro `check_suite.id`:
   `handled:false`. Resultado: um `cardEvent` e uma notificação para aquele card.
7. **Merge pelo botão contra o GitHub real.** 🔒 impossível sem GitHub App; o emulador usa o cliente falso.
   Continua só em teste com resposta simulada.

Casos de webhook medidos além da lista (todos `200`): `success` e `cancelled` no sha do merge
(`handled:false`), branch `feat/other` (`false`), sem `head_branch` (`false`), sha desconhecido (`false`),
card mergeado há 30h (`false`, depois de ajustar `closedAt` para 1h, `true`), suite com `pull_requests:
[{number:99}]` na base (`false`, o achado 🟡 do review reproduzido: a falha não chega ao card).

## Evidências e2e (em palavras)

Pilha própria (`pnpm stack:up`), emulador de Auth/Firestore/Storage, JDK 21, API e app em portas livres. O
webhook foi enviado assinado com o segredo de dev, direto no `POST /github/webhook` da API, contra a pilha.
Login pelo "Entrar com GitHub" do emulador (`qa-base-ci`, `qa-reader`). Os cards em Concluído foram
preparados gravando `pullRequest` merged no emulador; a falha do card "Tema escuro" foi produzida pelo
webhook real, não gravada à mão.

- Board escuro (`01`): selo no card em Concluído; sino com 1 não lida.
- Detalhe escuro (`02`) e claro (`05`): bloco "CI da base" com título, selo, "O CI de main falhou depois do
  merge.", link "Ver CI no GitHub", botão "Abrir card de correção"; linha do tempo com "O CI de main falhou
  depois do merge da PR #11: CI."
- Diálogo (`03`) e card criado (`04`): texto preenchido e navegação, descritos no item 3.
- Mobile claro (`06`, `07`, `08`) e escuro (`09`): bloco e selo sem corte e sem rolagem horizontal.
- Sino (`10`), preferências (`11`: "CI da base falhou depois do merge" ligado por padrão, último da lista) e
  papel leitor (`12`).
- Os prints ficam em `docs/features/base-ci-after-merge/test/e2e/` e o `.gitignore` os descarta; oito
  foram enviados ao card com `agent-board-upload` (board escuro, detalhe escuro e claro, board mobile claro,
  detalhe mobile escuro, sino, preferências e leitor). Sem dado de pessoa real: contas
  `qa-base-ci@example.com` e `qa-base-ci-reader@example.com`, só no emulador.
- Falta captura: board desktop em tema claro e board mobile em tema escuro. O selo claro foi medido no
  detalhe (5,25:1) e no board mobile claro; o escuro no board desktop e no detalhe mobile.

## Qualidade visual (Impeccable)

Passada manual com a lente de `critique` e `audit` na mesma sessão do `agent-browser`. O detector
(`scripts/impeccable detect`) e o `sloplint` não foram rodados, então as notas abaixo são de observação, não
de ferramenta. Nenhum achado alto: sem fluxo quebrado, contraste de texto acima de 4,5:1, foco visível nos
botões, estados de vazio e erro dentro do escopo não se aplicam, sem quebra de layout a 390px.

Notas de `audit` (0 a 4): acessibilidade 3 (link e botão com texto descritivo; `target=_blank` sem aviso
para leitor de tela, igual ao link da PR); tema 4 (claro e escuro medidos); responsivo 4; desempenho e
anti-padrões 3.

Achados médios e baixos:

- Baixo, detalhe do card, claro e escuro: o título "CI da base" e o selo "CI da base falhou" dizem a mesma
  coisa lado a lado. Provável em `CardBaseChecksFailure.tsx:57-62`.
- Baixo, detalhe do card: o bloco não tem divisor do cabeçalho da PR ("#11 feat: dark-theme"); os dois
  parecem a mesma lista. Provável em `CardPullRequest.tsx`, onde o bloco entra no fragmento.
- Baixo, mobile: "Ver CI no GitHub" é link sublinhado e o botão vem logo abaixo, com 8px entre os dois; o
  alvo de toque do link fica abaixo de 44px de altura. `CardBaseChecksFailure.tsx:67-75`.

## Ambiente do e2e

`pnpm stack:up` rodou quatro vezes, porque o segredo do webhook não chegava à API: o `stack` reconstrói o
ambiente a partir de `apps/api/.env.example` e zera qualquer variável de `.env.local`. Na última subida
coloquei um segredo gerado na hora em `GITHUB_WEBHOOK_SECRET` do `.env.example`, subi a pilha e reverti o
arquivo com `git checkout` logo depois do `stack:up` (o `git status` não mostra mudança nele). Portas da
pilha usada: app 54689, API 54690, Auth 54691, Firestore 54692, Storage 54694 (a saída do `stack:down` lista
54689 a 54696). As três pilhas anteriores (54325 a 54332, 54468 a 54475, 54606 a 54613) também foram
derrubadas, e a última saída do `pnpm stack:down` confirma "pilha derrubada; portas 54689, 54690, 54691,
54692, 54693, 54694, 54695, 54696 liberadas". O `stack:run` do `test:emulator` usou portas próprias e
liberou no fim. O emulador de outro processo em 8080 não foi tocado.

## Lacunas herdadas: veredito

- `reconcilePullRequests` adotando PR mergeada sem asserção de `mergeCommitSha`: **fechada** (teste novo no
  sync).
- Bloco com `board.executor` nulo, caso visual: **continua aberta** (o botão escondido tem teste; em tela
  não foi possível provocar).
- `pull-request-base-checks.test.ts` isolado: **saiu de escopo**; os casos estão em `pullRequestWebhook` e
  `boardNotifications` (conferi: branch diferente não lê cards, grava uma vez, verde não grava).
- Suite da base com `pull_requests` preenchido por PR de release aberta: **teste criado** (documenta o
  comportamento atual); a decisão de mudar o parser **continua aberta** e foi reproduzida no emulador.
- Texto da notificação sem asserção: **fechada** (teste novo em `notificationCopy.test.ts`).
- Transação real do Firestore na entrega repetida: **fechada**, medida no emulador.
- Merge pelo botão com `sha` real do GitHub: **continua aberta**, 🔒 sem infra.
- Notificação para `triggeredBy` e exclusão dos demais membros em ambiente real: **continua aberta** em
  tela; coberta por teste.

## Estado de dev alterado

Só o emulador, já derrubado: board `agent-board-demo--sample-app`, três cards movidos para Concluído com PR
mergeada, um rascunho "corrigir-o-ci-de-main", duas contas de GitHub do emulador, notificações e eventos.
Nada em projeto Firebase real; nenhuma conta nova em `docs/PRE-PRODUCTION.md`. A senha das contas de
e-mail do seed está em `docs/SETUP.md`; nenhuma credencial foi gravada neste relatório. Os scripts
temporários de preparação (`apps/api/scripts/_qa_*.mjs`) foram apagados.

## Arquivos do `/test`

Alterados: `apps/api/__tests__/pullRequestWebhook.test.ts`, `apps/api/__tests__/pullRequestSync.test.ts`,
`apps/app/__tests__/notificationCopy.test.ts`. Novos: `test/criterios-aceite.md`, `test/report.md` e os
prints em `test/e2e/` (ignorados pelo git).
