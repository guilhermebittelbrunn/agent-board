# Revisão: reverter uma entrega direto do card concluído

Escopo: `git diff origin/main...HEAD` na branch `feat/delivery-revert` (71 arquivos, cerca de 4.200 linhas). A
revisão rodou em modo board, dentro de um ciclo, só por leitura e gates estáticos.

Resultado: nenhum bloqueante. A feature segue para o `/test`.

Abaixo, `boards/` é `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/` e `lib/` é
`apps/api/(shared)/lib/`.

## Branch

- `feat/delivery-revert`, reutilizada. No modo board quem nomeia a branch é o board. Base `main`, já mergeada.
- Regex de validação do nome: passou.

## Revisão — delivery-revert

### 🔴 Bloqueante

Nenhum.

### 🟡 Atenção

- `lib/pull-request/delivery-revert-state.ts:158`: uma leitura atrasada do GitHub reabria um revert já mergeado.
  A sincronização automática lê a PR ainda aberta; antes de ela gravar, alguém faz o merge pelo board ou o
  webhook de fechamento chega; a gravação então aplicava o snapshot antigo e o card perdia o selo "Revertida". A
  leitura seguinte corrigia o estado, mas repetia "PR de revert mergeada" na linha do tempo, com autor "GitHub".
  **Corrigido**: a sincronização não grava mais sobre um revert que já saiu de `open`.
- `lib/github/github-rest-client.ts:977`: `revertPullRequest` usava o limite de 10 s das leituras, e as outras
  escritas de git do mesmo cliente usam 30 s. O GitHub monta o commit de revert dentro dessa chamada. Num
  repositório grande, o card mostraria "GitHub indisponível" com a PR já criada. **Corrigido** com
  `GIT_WRITE_TIMEOUT_MS`. A soma das chamadas de um pedido continua abaixo dos 2 minutos da reserva.

### 🟢 Sugestão / nit

- `boards/(components)/CardBaseChecksFailure.tsx:89`: sem os dois botões (viewer, ou entrega já revertida), sobrava
  uma `div` vazia com o espaçamento do bloco. **Corrigido** com `empty:hidden`.
- `lib/pull-request/delivery-revert.ts:59`: o motivo vai para o corpo da PR sem escape. Uma menção notifica, e
  "Fixes #12" fecha a issue no merge. Sem mudança: ver "Decisões".
- `lib/pull-request/delivery-revert-state.ts:74`: um webhook do revert também atualiza `pullRequestSyncedAt`, o que
  o da PR da entrega não faz. A tela mostra a hora do evento como a da última conferência. Sem mudança.
- O handoff diz que `FlowMetricsDoneCard.deliveryRevert` é obrigatório. No código ele é opcional
  (`packages/kanban-contract/src/flowMetrics.ts:153`); obrigatório é `FlowMetricsDelivery.reverted`. A API passa o
  card inteiro, então o campo chega.

### ✅ OK

- **Guard e papel.** `revert` e `revert/merge` usam `requireBoardApi("trigger")`, como o merge normal;
  `revert/sync` usa `"view"`, como a sincronização normal. A UI repete a regra com `canTriggerStages` sobre
  `effectiveRole`. O card é lido por `findBySlug(ctx.board.id, slug)`, depois do guard.
- **Dois pedidos ao mesmo tempo.** A reserva é gravada em transação antes da chamada ao GitHub, e o segundo pedido
  recebe `DELIVERY_REVERT_IN_PROGRESS`. Se o processo morre, a reserva vence em 2 minutos e o novo pedido procura
  antes a PR que ficou. `settleRequest` só grava se a reserva ainda for a dele.
- **Webhook.** O board sai do repositório e precisa ter a mesma instalação; o número só é procurado entre os cards
  desse board. O evento do revert sai do fluxo antes de `recordPullRequestClosed`, `onPullRequestComment` e
  `fixChecksAutomatically`. Fechamento repetido não duplica a linha do tempo.
- **Merge do revert.** Relê a PR, confere `expectedHeadSha` e usa `pullRequestActionRefusal` e
  `pullRequestRequiresChecks`, as mesmas regras da PR normal.
- **Fechado sem merge.** O estado `closed` não recusa novo pedido e devolve o card às regras normais do sync.
- **Refactor de `pull-request-snapshot.ts`.** `repositoryOf`, `readSnapshot` e `syncFailure` foram movidos sem
  mudança de lógica. `reconcilePullRequests` devolve os mesmos cards de antes, sem os reverts, então conflito e
  checks automáticos não rodam sobre eles. A única mudança na PR normal é `markReadyForReview` responder
  `GITHUB_RATE_LIMITED` quando o GraphQL recusa por limite.
- **Backlog.** Com revert aberto ou mergeado, `backlogPlacement` não tira o card de Concluído e `backlogSuspects`
  o ignora.
- **Erros.** Os cinco códigos novos têm texto em `apiErrors`.
- **Dados.** `requestedBy.userId`, `nodeId` e `dispatchAs` não saem no DTO. Na linha do tempo o motivo passa por
  `escapeMarkdownInline`; na tela ele é texto do React.
- **Índices e custo.** `listOpenReverts` usa duas igualdades, servidas pelos índices automáticos, como
  `listByStage`. É uma consulta a mais por minuto por board aberto.
- **Segurança** (`security-audit`, modo guidance, sobre rotas, webhook e cliente do GitHub): nenhum achado. As
  variáveis do GraphQL vão separadas da query, e quem escreve o motivo já tem escrita no repositório.
- **UI** (`web-design-guidelines`): rótulos, estados e confirmação presentes. O diff não traz animação, então
  `review-animations` não se aplica.

## Corte de MVP da spec

| Item | Situação no código |
|------|--------------------|
| Botão no painel da PR e ao lado de "Abrir card de correção" | Atendido. Com a base quebrada, aparece só ao lado da correção (decisão 1 do plano) |
| Confirmação com a PR, dependentes, merge manual e motivo | Atendido |
| Link, checks e estado do revert no card, com a PR da entrega visível | Atendido |
| Merge com as mesmas exigências, sem sair de Concluído | Atendido |
| Selo "Revertida" e linha do tempo com quem pediu e quando | Atendido |
| Números do fluxo contam e marcam | Atendido |
| Revert fechado libera a ação | Atendido no board; o segundo revert no GitHub real está por medir |
| Falha com motivo e link da PR original | Atendido |
| Segundo pedido leva à PR aberta; permissão conferida na API | Atendido |

## Contrato de `revertPullRequest`

O repositório não tem o schema GraphQL do GitHub, e o `gh` instalado (2.60.1) não tem o comando de revert. A
conferência é de memória, sem fonte lida nesta revisão:

- Input `pullRequestId`, `title`, `body` e `draft`; payload `pullRequest` (a original) e `revertPullRequest` (a
  nova). O código usa esses nomes e lê o campo certo. Certeza alta.
- Os campos pedidos da PR (`id`, `number`, `url`, `title`, `isDraft`, `headRefName`, `headRefOid`, `baseRefName`,
  `commits.totalCount`) são de `PullRequest`. Certeza alta.
- `type: "FORBIDDEN"` para falta de permissão do App: certeza média. Tipo do erro em conflito, nome da branch no
  segundo revert e recusa por `.github/workflows/`: não sei.

## Raio de impacto

- `packages/kanban-contract`: módulo novo `deliveryRevert`. `backlogPlacement`, `SuspectCard` e
  `FlowMetricsDoneCard` ganharam campos opcionais. `FlowMetricsDelivery.reverted` e `revertedLabel` são
  obrigatórios, e os consumidores (`apps/api/(shared)/lib/flow-metrics.ts`, `FlowDeliveries.tsx`) foram atualizados.
  O runner não usa nada disso.
- `packages/sdk`: três ações novas e `CardDTO.deliveryRevert` opcional. Só `apps/app` consome.
- `cardRepository.findByPullRequest` mudou de retorno; o único consumidor é o webhook.
- `CardPullRequest.tsx` exporta quatro partes que o painel do revert reaproveita, sem mudança nelas.

## Verificar no `/test`

1. GitHub real, se houver App instalado num repositório de teste: a mutation abre a PR com as permissões atuais;
   erro num revert com conflito; revert de PR que mexeu em `.github/workflows/`. Sem GitHub real, marcar como não
   verificado e manter a pendência de infra.
2. GitHub real: fechar o primeiro revert sem merge, sem apagar a branch, e pedir outro. Se o GitHub recusar porque
   `revert-<n>-<branch>` já existe, o card mostra `DELIVERY_REVERT_REJECTED`, que fala em conflito, e o item 7 do
   corte não se cumpre.
3. Emulador do Firestore: abrir um revert, esperar 60 s, recarregar o board e conferir que `mergeability` sai de
   `unknown`. Isso prova `listOpenReverts` com campo aninhado.
4. Pedido, merge pelo board e webhook repetido:
   `node scripts/github-webhook.mjs <boardId> <slug> merged --target revert`. A linha do tempo tem um só
   "mergeada", e o card segue em Concluído depois de um sync do backlog.
5. Fechar o revert por webhook, conferir a volta do botão e abrir o segundo.
6. Recusas nas branches `feat/qa-pr-revert-conflict` e `feat/qa-pr-revert-denied`: motivo e link da PR original no
   painel.
7. `viewer`: sem botão de reverter nem de merge, e 403 `BOARD_ROLE_INSUFFICIENT` ao chamar a API direto.
8. Base quebrada: "Reverter entrega" ao lado de "Abrir card de correção", uma vez só; como `viewer`, sem espaço
   vazio no fim do bloco.
9. Reserva parada: gravar `deliveryRevert` com `requestedAt` de 3 minutos atrás, sem PR nem erro. A tela mostra o
   pedido parado ao recarregar, e o botão volta.
10. Painel, diálogo e selos em claro e escuro, a 1440 px e 390 px, com motivo de 300 caracteres sem espaço.
11. Para onde vai o foco quando o diálogo fecha com sucesso, porque o botão que o abriu some.

## Lacunas de teste

- Selo "Revertida" em `BoardCardItem` e `BoardListView`: continua aberta.
- Teste com emulador para `listOpenReverts`: continua aberta. O item 3 acima cobre à mão.
- Nova: sincronização do revert com snapshot atrasado, a correção desta revisão
  (`apps/api/__tests__/pullRequestSync.test.ts`: `getPullRequest` devolve aberta depois de o card já ter o merge).
- Nova: `requestDeliveryRevert` com o revert anterior fechado abre outro, e com a reserva vencida procura a PR
  antes. Hoje só há teste da regra pura e do pedido que falhou.
- Nova: `mergeDeliveryRevert` recusado por `PULL_REQUEST_HEAD_CHANGED`, `PULL_REQUEST_CHECKS_NOT_PASSING` e
  `PULL_REQUEST_NOT_OPEN`.

## Decisões

Aplicada a recomendação, sem pergunta, porque a etapa rodou dentro de um ciclo.

| Decisão | Recomendação | Regra | Produto |
|---------|--------------|-------|---------|
| Neutralizar menções e palavras que fecham issue no motivo que vai para o corpo da PR | Deixar como está. Quem escreve já tem escrita no repositório e pode querer citar uma issue; o escape do repo quebraria URLs com `_` | `least_impact` | não |

## Fora do escopo

- `lib/pull-request/pull-request-sync.ts:115`: a PR da entrega tem a mesma corrida corrigida aqui no revert, e nela
  não há correção automática. Se um merge é gravado enquanto uma sincronização lê a PR ainda aberta, o card vai
  para Concluído com a PR marcada como aberta. `syncCardPullRequest` ignora card fora da etapa de PR, então o
  estado fica errado, e "Reverter entrega" não aparece. O problema é anterior a esta branch.

## Gates

| Comando | Resultado |
|---------|-----------|
| `pnpm turbo run lint typecheck` | 14/14 tarefas, sem cache |
| `pnpm check` | 1744 arquivos, sem erros |
| `pnpm --filter api test apiErrorCodes` | 1 arquivo, 2 testes |
| `pnpm --filter api test` só nos 5 arquivos afetados pelas correções | 170 testes |
| `pnpm --filter app test` em `cardBaseChecksFailure` e `cardDeliveryRevert` | 2 arquivos, 12 testes |

A suíte completa, `test:emulator`, `build` e `pnpm e2e` não rodaram nesta etapa.

## Plano de commits

1. `fix(api): keep a merged revert when a stale read arrives`: `apps/api/(shared)/lib/pull-request/delivery-revert-state.ts`
2. `fix(api): give the revert mutation the git write timeout`: `apps/api/(shared)/lib/github/github-rest-client.ts`
3. `style(app): drop the empty action row of the base checks notice`: `boards/(components)/CardBaseChecksFailure.tsx`
4. `docs(features): delivery-revert`: `docs/features/delivery-revert/review/review.md` e `docs/features/delivery-revert/STATE.md`

Commits realizados e enviados para `origin/feat/delivery-revert`:

- `5f5e209e` fix(api): keep a merged revert when a stale read arrives
- `c260d87d` fix(api): give the revert mutation the git write timeout
- `abfc7e32` style(app): drop the empty action row of the base checks notice
- este arquivo e o `STATE.md`, em `docs(features): delivery-revert`
