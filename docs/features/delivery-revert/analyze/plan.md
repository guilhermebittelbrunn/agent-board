# Plano: reverter uma entrega direto do card concluído

Spec de origem: `specs/features/delivery-revert.md` (aprovada no board). Análise feita dentro de um ciclo, sem
perguntas. As decisões estão na seção 11, cada uma com a regra usada.

## Etapa 1: análise

### 1. Contexto

Depois do merge, o card vai para Concluído e o board só oferece abrir uma tarefa de correção
(`CardBaseChecksFailure.tsx:79`). Quem quer desfazer a entrega sai do board, reverte a PR no GitHub e o card
original continua dizendo que a entrega vale.

Objetivo: do card concluído, uma pessoa com papel `operator` ou acima abre a PR de revert, acompanha os checks
dela, faz o merge pelo board e vê o card marcado como "Revertida".

**Corte de MVP (da spec, não re-litigado):**

- "Reverter entrega" no painel da PR do card concluído por merge e, com a base quebrada, ao lado de "Abrir card de
  correção".
- Confirmação com a PR que será desfeita, o aviso de merge manual, os cards que declaram depender deste e o motivo
  opcional, que vai para o corpo da PR.
- PR de revert contra a base, com link, checks e estado no card original. A PR da entrega continua visível.
- Merge do revert com as mesmas exigências das outras PRs, sem tirar o card de Concluído.
- Depois do merge, pelo board ou pelo GitHub: selo "Revertida" e linha do tempo com quem pediu e quando.
- Números do fluxo contam a entrega revertida e a mostram marcada.
- Revert fechado sem merge libera a ação de novo. Falha do GitHub mostra o motivo e o link da PR original.
- Segundo pedido com a PR aberta leva a ela. Permissão conferida na API.

**Fora de escopo (da spec):** merge automático do revert; agente resolvendo conflito do revert; reconhecer revert
aberto direto no GitHub; voltar o card para Tarefas e refazer na mesma branch; corrigir `specs/` à mão.

**Apps impactados:** `packages/kanban-contract`, `packages/sdk`, `apps/api`, `apps/app`,
`packages/internationalization`. `apps/runner` não muda: nenhum agente participa.

#### 1.1 Fontes

- Lidas: a spec, o código citado, `docs/board/ACCESS.md`, `ARCHITECTURE.md` e `DECISIONS.md`.
- **Não lidas:** a documentação do GitHub. `WebFetch` e `WebSearch` foram recusados neste ambiente em 2026-12-24.
  As duas páginas citadas pela spec
  ([reverter uma PR](https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/incorporating-changes-from-a-pull-request/reverting-a-pull-request)
  e [GraphQL, pull requests](https://docs.github.com/en/graphql/reference/pulls)) foram consultadas por quem
  escreveu a spec em 2026-12-23. A spec confirma só que a mutation `revertPullRequest` existe, que ela cria uma PR
  nova e que conflito pode impedir o revert.

O contrato usado neste plano vem de conhecimento prévio, sem conferência na fonte:

| Item | O que o plano assume | Conferido? |
|------|----------------------|------------|
| Input `RevertPullRequestInput` | `pullRequestId: ID!`, `title: String`, `body: String`, `draft: Boolean`, `clientMutationId` | Não |
| Payload | `pullRequest` é a PR original; `revertPullRequest` é a PR nova | Não |
| Erros | HTTP 200 com `errors[]`; `type` pode vir ausente | Em parte: o cliente atual já trata assim (`github-rest-client.ts:922-931`) |
| Texto ou `type` do erro de conflito | Nenhum. O plano não depende dele | Não documentado que se saiba |
| Permissões | Contents e Pull requests em escrita | Não |
| PR que mexeu em `.github/workflows/` sem a permissão Workflows | O GitHub deve recusar | Não |
| Nome da branch criada | `revert-<número>-<branch original>` | Não |

**Primeiro passo do `/develop`:** abrir a página GraphQL acima e conferir input e payload. Se o ambiente também não
deixar, seguir com a tabela e manter os itens em "Verificar no `/test`" (seção 8).

### 2. Dados (Firestore)

Coleção `card`, documento já existente. Um mapa novo, `deliveryRevert`, ao lado de `pullRequest`. Um campo só: o
pedido, a PR e a falha mudam juntos, na mesma transação.

| Campo | Tipo | `null`? | Por quê |
|-------|------|---------|---------|
| `deliveryRevert` | mapa | sim; ausente em card antigo | Não há revert pedido |
| `.deliveryNumber` | `number` | não | Número da PR desfeita. Se o card ganhar outra PR depois, o revert antigo deixa de valer sem precisar de limpeza |
| `.requestedBy` | `{ userId, login }` | não | Quem pediu |
| `.requestedAt` | `Timestamp` | não | Quando pediu; também mede a trava de pedido em andamento |
| `.reason` | `string` | sim | Motivo, até 300 caracteres |
| `.pullRequest` | `CardPullRequest` | sim, até o GitHub responder | A PR de revert, no mesmo formato da PR do card |
| `.error` | `{ code, at }` | sim | Última falha ao abrir |

O formato igual ao de `pullRequest` permite reaproveitar `applyPullRequestEvent`, `applyPullRequestSnapshot`,
`pullRequestDocument` (`card.mapper.ts:628`), `toPullRequest` (`:573`) e `toPullRequestDTO` (`:783`).

**Estados**, derivados e nunca gravados:

| Estado | Condição | Ação "Reverter entrega" |
|--------|----------|-------------------------|
| `none` | sem revert, ou `deliveryNumber` de outra PR | oferecida |
| `requesting` | sem PR, sem erro, pedido há menos de 2 min | escondida; a API responde 409 |
| `stalled` | igual ao anterior, há 2 min ou mais | oferecida |
| `failed` | sem PR, com erro | oferecida |
| `open` | PR aberta | escondida; a API devolve o card como está |
| `closed` | PR fechada sem merge | oferecida |
| `merged` | PR mergeada | escondida; a API responde 409 |

**Consultas e índices**

- `findByPullRequest` já lê todos os cards do board e filtra em memória (`card.repository.ts:344-352`). Procurar também
  em `deliveryRevert.pullRequest.number` não acrescenta leitura nem índice.
- `openPullRequestNumbersAt` (`pull-request-webhook.ts:384`) também parte de `listByBoard`. Mesmo caso.
- Consulta nova, `listOpenReverts(boardId)`: duas igualdades, `boardId` e `deliveryRevert.pullRequest.state == "open"`.
  O Firestore atende igualdades com os índices de campo único, como já acontece em `listByStage`
  (`card.repository.ts:183-201`). O `firestore.indexes.json` não tem isenção para `card`, então nada muda nele.
- Custo: `reconcilePullRequests` roda no máximo uma vez por minuto por board (`pull-request-sync.ts:382-396`). A
  consulta nova soma 1 leitura por minuto num board aberto sem revert. Sem ela, a PR de revert ficaria em
  "Calculando se dá para mergear…" até alguém sincronizar, porque o webhook não traz `mergeable`.

**Dados existentes:** nenhum backfill. Ausente vira `null` no mapper. Card antigo com `pullRequest.nodeId` nulo
continua elegível: a API lê a PR pelo número e usa o `nodeId` da resposta (`toPullRequest` do cliente já o mapeia).

### 3. Contrato `@repo/sdk`

- `CardDTO.deliveryRevert?: CardDeliveryRevertDTO | null`, opcional como `activeRun` e `coverImage`, para não quebrar
  fixture. O DTO não leva `userId` nem `nodeId`.
- `RevertDeliveryRequest = { reason?: string }`. O merge usa o `PullRequestActionRequest` atual.
- Três métodos em `boardCard`, sobre o `pullRequestPost` que existe (`boardCard/action.ts:437`).
- `FlowMetricsDelivery.reverted: boolean` chega ao app pelo `BoardFlowMetricsDTO`.

### 4. API

#### 4.1 Rotas

| Rota | Guard | Corpo | O que faz |
|------|-------|-------|-----------|
| `POST /boards/:id/cards/:slug/pull-request/revert` | `requireBoardApi("trigger")` | `{ reason? }` | Abre a PR de revert, ou devolve o card se já houver uma aberta |
| `POST .../pull-request/revert/merge` | `requireBoardApi("trigger")` | `{ expectedHeadSha }` | Faz o merge da PR de revert |
| `POST .../pull-request/revert/sync` | `requireBoardApi("view")` | nenhum | Lê a PR de revert no GitHub, com o piso de 5 s |

`trigger` é o guard do merge atual (`pull-request/merge/route.ts`) e equivale a `canTriggerStages`
(`roles.ts:47`). Papel menor recebe `BOARD_ROLE_INSUFFICIENT`, 403 (`board-access.ts:227`).

#### 4.2 Abrir o revert

1. Card pelo slug dentro do board (`findBySlug`); ausente, 404.
2. Sem cliente do GitHub, `GITHUB_APP_NOT_CONFIGURED`, sem gravar nada.
3. **Reserva em transação** com `cardRepository.updatePullRequest`, que já relê o card e aplica o updater
   (`card.repository.ts:358-386`). Dentro dela a regra pura decide: recusar, devolver o que há, ou gravar
   `deliveryRevert` sem PR. Dois cliques simultâneos disputam essa transação e só um chama o GitHub.
4. Se a reserva substituiu um pedido sem PR da mesma entrega (`failed` ou `stalled`), procurar antes uma PR aberta
   na branch `revert-<n>-<headRef>` com `findOpenPullRequest`. Achou, contra a mesma base: adota.
5. `nodeId` nulo: `getPullRequest` pelo número.
6. `client.revertPullRequest(...)`, com `draft: false` e sem título, para o GitHub usar o padrão dele.
7. Erro `unprocessable`: repetir a busca do passo 4. Nada encontrado, a falha segue.
8. Sucesso: gravar a PR e escrever o evento. Falha: gravar `error`, escrever o evento e responder com o código.

**Falha entre o GitHub criar a PR e o card ser gravado.** O card fica em `requesting`; depois de 2 min passa a
`stalled` e o novo pedido cai no passo 4. Um timeout do GitHub (10 s, `github-rest-client.ts:27`) vira `failed` e cai
no mesmo passo. A recuperação depende do nome da branch, que não foi conferido. Se o nome for outro, o novo pedido
pode abrir uma segunda PR, e a pessoa fecha uma delas no GitHub.

#### 4.3 Merge do revert

O `runPullRequestAction` recusa card fora da etapa de PR (`pull-request-actions.ts:265-271`) e **não muda**. O merge do
revert é uma função própria que usa as mesmas peças:

- leitura fresca antes de agir, com o `readSnapshot` do sync;
- cabeça igual à que a pessoa viu, senão `PULL_REQUEST_HEAD_CHANGED`;
- `pullRequestActionRefusal("merge", ...)` com `requireChecks: pullRequestRequiresChecks(board.config)`: cobre
  rascunho, mergeability, checks e board sem checks (`pullRequest.ts`, função `mergeRefusal`);
- método de `stage.pullRequest?.mergeMethod`, padrão `merge`;
- os mesmos códigos de erro de `actionErrorCode`.

Depois do merge ela grava o estado e escreve o evento. Não chama `recordPullRequestClosed`, porque essa função termina
em `settlePullRequest` e notifica `pr_merged` (`pull-request-closure.ts:42-45`). O card não muda de coluna nem de
`movedAt`, então a contagem do fluxo fica igual.

#### 4.4 Webhook

`applyToCard` (`pull-request-webhook.ts:333`) hoje faz tudo pelo `card.pullRequest`. A busca passa a dizer qual das
duas PRs bateu. Se for a de revert, o evento passa por `applyPullRequestEvent` e a função retorna ali. Com isso não
rodam `settlePullRequest`, `onPullRequestComment`, `fixChecksAutomatically` nem `personPushPatch`.

| Evento na PR de revert | Efeito no card |
|------------------------|----------------|
| `check_suite`, `status`, `deployment_status`, review | Atualiza checks, previews e reviews da PR de revert |
| push (`synchronize`) | Nova cabeça, checks zerados, mergeability `unknown` |
| `edited`, `ready_for_review`, `converted_to_draft` | Título ou rascunho |
| `closed` com merge | `merged` e evento na linha do tempo, uma vez só (`wasOpen`) |
| `closed` sem merge | `closed`, evento, e a ação volta |
| `reopened` | Volta a `open` se ainda for a PR guardada. Se já houver outro revert no card, o número não bate e o evento é ignorado |
| comentário | Nada. Não grava |

A resolução automática de conflito e a correção de checks também rodam em `tickSafely` sobre os cards que
`reconcilePullRequests` devolve (`tick-safely.ts:51-62`). Os cards de revert são conferidos ali, mas ficam fora desse
retorno.

#### 4.5 CI da base

- Depois do revert mergeado, uma suíte vermelha atrasada no commit da entrega não gera mais aviso: `recordBaseCheckSuite`
  pula o card revertido.
- O board não acompanha o CI da base no commit do merge do revert. A spec não pede; virou sugestão no retorno.

#### 4.6 Sync do backlog

`backlogPlacement` só tira de Concluído o card com `doneBySync` (`boardLanes.ts:94-96`). O card mergeado tem
`doneBySync: false`, gravado por `move` (`card.repository.ts:467`), e já fica parado. O caso perigoso é o card que teve
a PR mergeada, voltou para Tarefas e foi posto em Concluído pelo sync: depois do revert, a spec deixa de constar como
entregue e ele sairia.

A função ganha `keepDone`. O valor é verdadeiro quando o revert atual está `open` ou `merged`. O `open` entra por causa
da corrida em que o sync lê a base já revertida antes de o webhook do merge chegar.

**Suspeitas de entrega.** `backlogSuspects` aponta como "entregue e não arquivada" todo card em Concluído com PR
mergeada e spec não entregue (`backlogAudit.ts:60-69`). Um card revertido cairia ali, e a auditoria sugerida
arquivaria a spec que o revert trouxe de volta. Card com `keepDone` sai da lista.

**Dependências.** Os bloqueios vêm do status da spec na base, não da coluna do card (`backlogApproval.ts:52-65`). Se o
revert devolve a spec ao status anterior, o próximo sync já marca os dependentes em Tarefas como `dependency_pending`.
Card revertido deixa de contar como entregue sem código novo. Se a spec foi arquivada numa PR separada, o status na
base continua entregue e os dependentes seguem liberados.

#### 4.7 Erros

| `error.code` | Status | Quando | Novo? |
|--------------|--------|--------|-------|
| `DELIVERY_NOT_REVERTIBLE` | 409 | Card fora de Concluído ou sem PR mergeada | sim |
| `DELIVERY_ALREADY_REVERTED` | 409 | Revert já mergeado | sim |
| `DELIVERY_REVERT_IN_PROGRESS` | 409 | Outro pedido há menos de 2 min | sim |
| `DELIVERY_REVERT_REJECTED` | 422 | GitHub recusou criar (conflito é a causa comum) | sim |
| `DELIVERY_REVERT_PERMISSION_MISSING` | 503 | GitHub respondeu falta de permissão ao criar | sim |
| `PULL_REQUEST_NOT_OPEN`, `PULL_REQUEST_HEAD_CHANGED`, `PULL_REQUEST_NOT_MERGEABLE`, `PULL_REQUEST_CHECKS_NOT_PASSING` | 409 | Merge do revert | não |
| `GITHUB_*`, `CARD_NOT_FOUND`, `BOARD_ROLE_INSUFFICIENT`, `VALIDATION_FAILED` | atuais | iguais às outras rotas | não |

### 5. Front-end

Tela · card concluído · estados: carregando (página atual), sem revert, abrindo, aberta, falhou, fechada, revertida.
Reutiliza `Card`, `Badge`, `Alert`, `Button`, `Dialog`, `AlertDialog` e `HookFormTextarea`. Direção visual: a de
[`design-overhaul`](../../design-overhaul/spec.md), sem animação nova.

- **Botão.** `RevertDeliveryButton` guarda o botão e o diálogo. Fica no fim do painel da PR. Com
  `baseCheckFailure`, aparece ao lado de "Abrir card de correção" e não se repete no fim. Ele não depende de
  `board.executor`, ao contrário do "Abrir card de correção" (`CardBaseChecksFailure.tsx:46-47`).
- **Diálogo.** Segue o `DiscardCardDialog`: RHF, motivo preservado se a API recusar, botão destrutivo. A lista de
  dependentes usa `useListBoardCards` e só é montada com o diálogo aberto. Carregando ou com erro, o texto diz isso e
  a confirmação continua liberada.
- **Painel "PR de revert".** `CardDeliveryRevert`, logo abaixo do painel da PR no detalhe
  (`CardDetailClient.tsx:497`). Mostra quem pediu, quando e o motivo; `PullRequestDetails` da PR de revert; e, com ela
  aberta, mergeability, "Fazer merge" e "Sincronizar agora". Na falha, um `Alert` com o motivo e o link da PR original.
  Para viewer, tudo menos o merge.
- **Selo.** "Revertida" (`Badge` `warning`) no card do quadro (`CardStatusBadges`), na lista (`RowBadges`, que não tem
  selo de base quebrada) e no painel. No card revertido o selo substitui "CI da base falhou". O bloco da base no
  detalhe continua, sem "Abrir card de correção".
- **Números do fluxo.** Selo "Revertida" ao lado do título em `FlowDeliveries` e "(revertida)" no markdown copiado.
- **Mobile.** Botões em `flex-wrap`; nomes de card e branch com `break-words`; conferir em 390 px.

Nenhuma `queryKey` nova. As mutations invalidam o card, a lista e os eventos, como `pullRequestOptions` já faz
(`useBoardCardCrud.tsx:366`).

### 6. Autorização e segurança

- Papel conferido nas três rotas; a UI só esconde.
- O card é buscado por board e slug. O webhook continua achando o board pelo repositório e conferindo a instalação.
- O motivo é texto de pessoa. No corpo da PR vai como texto; na linha do tempo passa por `escapeMarkdownInline`. Nenhum
  agente o recebe como instrução.
- O token do App não sai do servidor. O log do erro GraphQL leva só o `type`, nunca a mensagem.
- **Permissão Workflows.** `ACCESS.md` lista Contents e Pull requests em escrita e não cita Workflows. O plano não pede
  permissão nova. Se o GitHub recusar o revert de uma PR que mexeu em `.github/workflows/`, a pessoa vê o motivo e o
  link. O merge de uma PR dessas pelo App teria a mesma limitação hoje.

### 7. Testes (Vitest)

| Nível | Arquivo | O que prova |
|-------|---------|-------------|
| Contrato | `deliveryRevert.test.ts` (novo) | Os sete estados, `deliveryNumber` de outra PR, limite de 2 min, recusas, `keepDone`, dependentes |
| Contrato | `boardLanes.test.ts`, `backlogAudit.test.ts` | Card `doneBySync` com `keepDone` não sai; revertido não vira suspeito |
| Contrato | `flowMetrics.test.ts`, `deliveryNotes.test.ts` | `reverted: true` sem mudar `done`; "(revertida)" no markdown |
| API, mapper | `cardMapper.test.ts` | Ida e volta das datas; ausente vira `null`; DTO sem `userId` e `nodeId` |
| API, cliente | `githubRestClient.test.ts` | Corpo da mutation, mapeamento da PR, `FORBIDDEN`, `RATE_LIMITED`, erro sem `type`; `markReadyForReview` igual |
| API, serviço | `deliveryRevert.test.ts` (novo) | Abrir, idempotência, dois pedidos simultâneos, `nodeId` nulo, adoção depois de falha, falha gravada, merge e recusas |
| API, rota | `deliveryRevertRoutes.test.ts` (novo) | Guard `trigger` e `view`, corpo inválido, códigos |
| API, webhook | `pullRequestWebhook.test.ts` | A tabela da seção 4.4; `settle`, `onPullRequestComment` e correção automática não chamados; PR normal sem mudança |
| API, sync | `pullRequestSync.test.ts`, `cardReadBudget.test.ts`, `cardSync.test.ts` | Revert conferido e fora do retorno; uma consulta a mais por minuto; card parado em Concluído |
| App | `cardDeliveryRevert.test.tsx`, `revertDeliveryButton.test.tsx` (novos) | Estados, viewer, motivo, dependentes |
| App | `cardPullRequest`, `cardBaseChecksFailure`, `boardCardItem`, `boardListView`, `flowDeliveries` | Botão uma vez só, selos |

Nenhum teste novo precisa de emulador: `listOpenReverts` são igualdades sem índice composto.

### 8. O que o `/test` vai percorrer

Com emulador e GitHub falso:

| Fluxo | Como produzir | Medir |
|-------|---------------|-------|
| F1 Abrir | Card mergeado pelo board, "Reverter entrega" com motivo | Painel da PR de revert, evento, botão some |
| F2 Merge | "Fazer merge" no painel | Card em Concluído, selo no quadro, na lista e em Números do fluxo; total igual |
| F3 Fechada | `github-webhook closed --target revert` | Entrega vale, botão volta; `reopened` reabre |
| F4 Falha | Branch `feat/qa-pr-revert-conflict` e `feat/qa-pr-revert-denied` | Alerta com motivo e link; novo pedido possível |
| F5 Base quebrada | Falha da base no commit do merge | Dois botões lado a lado; depois do revert, só o selo "Revertida" |
| F6 Papel | Pessoa `viewer` | Sem botão nem merge; POST direto responde 403 |
| F7 Sync | Sync do backlog com o card revertido | Continua em Concluído, fora das suspeitas |
| F8 Corrida | Dois POST simultâneos | Uma PR; o outro recebe 409 ou o card com a PR |

Temas claro e escuro; 1440 e 390 px.

**Verificar no `/test` com GitHub real** (repositório de teste com o App instalado; sem ele, marcar como não verificado):

1. Input e payload de `revertPullRequest`, inclusive com o token de instalação.
2. Contents e Pull requests em escrita bastam.
3. O que volta num conflito (`type` e HTTP).
4. Revert de PR que mexeu em `.github/workflows/`, sem Workflows no App.
5. Nome da branch criada e o que acontece ao reverter de novo depois de fechar a primeira PR.
6. O CI do repositório roda na PR aberta pelo App.

### 9. Critérios de aceite

# Critérios de Aceite (Checklist)

- [ ] **A ação aparece só em entrega por merge**
  Card em Concluído com PR mergeada mostra "Reverter entrega" para `operator` ou acima. Card posto em Concluído sem PR,
  com PR fechada, em outra coluna ou já revertido não mostra. Card antigo sem `nodeId` mostra e funciona.

- [ ] **Com a base quebrada, a ação fica ao lado da correção**
  O bloco "CI da base" mostra "Abrir card de correção" e "Reverter entrega" juntos. O botão não se repete no fim do
  painel. Sem executor disponível, só o revert aparece.

- [ ] **A confirmação informa o que vai acontecer**
  O diálogo cita o número da PR, diz que o merge do revert é manual e lista os cards não descartados que declaram
  depender deste. Sem dependentes, diz isso. Se a lista não carregar, avisa e deixa confirmar.

- [ ] **O motivo é opcional e vai para a PR**
  Vazio, a PR sai sem a linha de motivo. Acima de 300 caracteres, o formulário recusa e a API responde
  `VALIDATION_FAILED`. Se a API falhar, o texto continua no diálogo.

- [ ] **A PR de revert aparece no card original**
  Link, estado, checks e reviews aparecem no painel "PR de revert", com quem pediu e quando. O painel da PR da entrega
  continua com os dados dela. O card não sai de Concluído.

- [ ] **Pedido repetido não abre outra PR**
  Com a PR aberta, `POST .../pull-request/revert` responde 200 com o card e não chama o GitHub. Dois pedidos ao mesmo
  tempo criam uma PR; o segundo recebe `DELIVERY_REVERT_IN_PROGRESS` ou o card já com a PR.

- [ ] **O merge do revert tem as exigências das outras PRs**
  Rascunho, conflito, mergeability desconhecida, checks pendentes ou falhando e cabeça trocada recusam com os códigos
  atuais. Board com `requireChecks: false` aceita PR sem checks. O caminho de merge da PR normal não muda.

- [ ] **Depois do merge, a entrega fica marcada**
  Pelo board ou pelo GitHub, o card continua em Concluído com "Revertida", e a linha do tempo registra o pedido, com
  autor e horário, e o merge. Webhook repetido não duplica o evento.

- [ ] **Revert fechado sem merge devolve a ação**
  A entrega segue valendo, sem selo, e "Reverter entrega" volta. Reabrir a mesma PR esconde a ação. Reabrir uma PR
  antiga, com outra no lugar, não muda o card.

- [ ] **Falha do GitHub fica visível**
  Conflito mostra `DELIVERY_REVERT_REJECTED` e permissão mostra `DELIVERY_REVERT_PERMISSION_MISSING`, com o link da PR
  original. O motivo continua depois de recarregar a página e a pessoa pode tentar de novo.

- [ ] **Eventos do revert não disparam a etapa de PR**
  Comentário, review, check vermelho ou conflito na PR de revert não iniciam `onPrComment`, `onChecksFailed` nem
  `onConflict`. O card não muda de coluna, de estado nem de branch.

- [ ] **O sync não mexe no card revertido**
  Depois de um sync com a spec de volta ao backlog, o card continua em Concluído, inclusive se o sync o pôs lá. Ele não
  aparece entre as suspeitas de entrega não arquivada.

- [ ] **Números do fluxo mantêm a contagem**
  O total de concluídos não muda. A entrega aparece com "Revertida" e, no markdown copiado, com "(revertida)".

- [ ] **A API confere o papel**
  `viewer` recebe 403 `BOARD_ROLE_INSUFFICIENT` ao pedir ou mergear o revert. Ele vê o painel e pode sincronizar.

## Etapa 2: blueprint técnico

### 10.1 Contrato (`packages/kanban-contract/src/deliveryRevert.ts`, novo)

```ts
export const DELIVERY_REVERT_REASON_MAX = 300;
export const DELIVERY_REVERT_CLAIM_MS = 120_000;

export const revertDeliverySchema = z.object({
    reason: z.string().trim().max(DELIVERY_REVERT_REASON_MAX).optional(),
});

export type DeliveryRevert = {
    /** The merged pull request this one undoes; a later pull request of the card makes it history. */
    deliveryNumber: number;
    requestedBy: RunPerson;
    requestedAt: string;
    reason: string | null;
    pullRequest: CardPullRequest | null;
    error: { code: string; at: string } | null;
};

export type DeliveryRevertStatus =
    | "none" | "requesting" | "stalled" | "failed" | "open" | "closed" | "merged";

/** Structural, so the API record and the DTO both fit. */
type RevertibleCard = {
    pullRequest: Pick<CardPullRequest, "number" | "state"> | null;
    deliveryRevert?: {
        deliveryNumber: number;
        requestedAt: string;
        pullRequest: Pick<CardPullRequest, "state"> | null;
        error: object | null;
    } | null;
};

export function deliveryRevertStatus(card: RevertibleCard, now?: Date): DeliveryRevertStatus;
export const isDeliveryReverted = (card: RevertibleCard) => deliveryRevertStatus(card) === "merged";
/** The base may already lack the delivery, so the sync leaves the card in Done. */
export const keepsRevertedInDone = (card: RevertibleCard) => /* "open" | "merged" */;

/** `null` when a new revert may start; an open one is not a refusal, the caller answers with it. */
export function deliveryRevertRefusal(
    card: RevertibleCard & { lane: CardLane },
    now: Date
): "DELIVERY_NOT_REVERTIBLE" | "DELIVERY_ALREADY_REVERTED" | "DELIVERY_REVERT_IN_PROGRESS" | null;

export const canOfferDeliveryRevert = (card, now) =>
    deliveryRevertStatus(card, now) !== "open" && deliveryRevertRefusal(card, now) === null;

export function declaredDependents<Card extends { slug: string; lane: CardLane; spec: { dependsOn: readonly string[] } }>(
    cards: readonly Card[], slug: string
): Card[];
```

Mudanças nos vizinhos:

```diff
 // boardLanes.ts
 export function backlogPlacement(input: {
     lane: CardLane | null; doneBySync: boolean; delivered: boolean;
+    keepDone?: boolean;
 })
-    if (lane === "done" && doneBySync && !delivered) {
+    if (lane === "done" && doneBySync && !delivered && !input.keepDone) {

 // backlogAudit.ts: SuspectCard ganha `deliveryRevert`; o filtro pula keepsRevertedInDone(card)

 // flowMetrics.ts
 FlowMetricsDoneCard   + deliveryRevert?: ...
 FlowMetricsDelivery   + reverted: boolean      // isDeliveryReverted(card)

 // deliveryNotes.ts
 formatDeliveryNotesMarkdown({ heading, deliveries, revertedLabel })  // " (revertida)" depois do título
```

`computeFlowMetrics` recebe os cards lidos na hora (`flow-metrics.ts:39-43`). Não existe snapshot, então o selo aparece
na leitura seguinte.

### 10.2 SDK

```ts
export type CardDeliveryRevertDTO = Omit<DeliveryRevert, "requestedBy" | "pullRequest"> & {
    requestedBy: { login: string };
    pullRequest: CardPullRequestDTO | null;
};
export type RevertDeliveryRequest = { reason?: string };

revertDelivery(boardId, slug, body: RevertDeliveryRequest): Promise<CardDTO>;          // "revert"
mergeDeliveryRevert(boardId, slug, body: PullRequestActionRequest): Promise<CardDTO>;  // "revert/merge"
syncDeliveryRevert(boardId, slug): Promise<CardDTO>;                                   // "revert/sync"
```

Exemplo de resposta, reduzido ao campo novo:

```json
{ "data": { "slug": "export-csv", "lane": "done", "deliveryRevert": {
  "deliveryNumber": 12, "requestedBy": { "login": "octocat" },
  "requestedAt": "2026-12-24T12:00:00.000Z", "reason": "Quebrou o login.", "error": null,
  "pullRequest": { "number": 15, "state": "open", "checksSummary": "pending" } } } }
```

### 10.3 API

**Cliente do GitHub.** Método novo na interface (`github-client.ts:238`, perto de `markReadyForReview`), no REST e no falso:

```ts
revertPullRequest(repo: GithubRepositoryRef, input: { nodeId: string; body: string }): Promise<GithubPullRequest>;
```

```graphql
mutation($id: ID!, $body: String!) {
  revertPullRequest(input: { pullRequestId: $id, body: $body, draft: false }) {
    revertPullRequest {
      id number url title isDraft headRefName headRefOid baseRefName commits { totalCount }
    }
  }
}
```

A mutation devolve todos os campos do card, sem segunda chamada depois de criar a PR. Resposta sem
`revertPullRequest` é `unavailable`. O tratamento de `errors` (`github-rest-client.ts:923-931`) sai para uma função usada
pelas duas mutations:

```ts
function graphqlFailure(errors, status): GithubApiError | null
// FORBIDDEN → permission_denied · RATE_LIMITED → rate_limited · resto ou sem type → unprocessable
```

**Cliente falso.** Cria a entrada `revert-<n>-<head>` no `Map` atual, com `fake-node-<n>` resolvido por `recall`. Recusa
PR que não esteja mergeada. Branches reservadas novas: `feat/qa-pr-revert-conflict` (`unprocessable`) e
`feat/qa-pr-revert-denied` (`permission_denied`). O script `github-webhook.mjs` ganha `--target revert`, que manda o
evento com `card.deliveryRevert.pullRequest` no lugar de `card.pullRequest`.

**Repositório e mapper**

```ts
// CardPullRequestPatch
deliveryRevert?: DeliveryRevert | null;            // gravado por deliveryRevertDocument()

// substitui findByPullRequest, que só o webhook usa
findByPullRequest(boardId, number): Promise<{ card: CardRecord; target: "delivery" | "revert" } | null>;
// a entrega vence se os dois baterem

listOpenReverts(boardId): Promise<CardRecord[]>;   // filtra deletedAt em memória
```

No mapper: `toDeliveryRevert`, `deliveryRevertDocument`, `"deliveryRevert"` em `PERSISTED_KEYS` e o DTO em `toCardDTO`
(`card.mapper.ts:810`). O `fakeCardRepository.ts` acompanha.

**Serviço** (`(shared)/lib/pull-request/delivery-revert.ts`, novo)

```ts
export async function requestDeliveryRevert({ board, slug, reason, by, now }): Promise<PullRequestActionResult> {
    // ... card, client
    let outcome: Refusal | "existing" | "claimed" = "claimed";
    let previous: DeliveryRevert | null = null;
    const claimed = await cardRepository.updatePullRequest(card.id, (stored) => {
        previous = stored.deliveryRevert ?? null;
        if (deliveryRevertStatus(stored, now) === "open") { outcome = "existing"; return null; }
        const refusal = deliveryRevertRefusal(stored, now);
        if (refusal !== null) { outcome = refusal; return null; }
        outcome = "claimed";
        return { deliveryRevert: newRequest(stored.pullRequest, by, reason, now) };
    });
    // existing → { ok: true, card }; refusal → 409
    try {
        const opened = await openOrFindRevert(client, repo, delivery, { retrying, body });
        // grava só se deliveryNumber e requestedAt ainda forem os desta reserva
    } catch (error) {
        // GithubApiError → grava error, evento revertFailed, devolve o código
        // outro erro → propaga; o card fica em "requesting" até a reserva vencer
    }
}

export async function syncDeliveryRevert({ board, card, force, respectFloor, now }): Promise<PullRequestSyncResult>;
export async function mergeDeliveryRevert({ board, slug, expectedHeadSha, by }): Promise<PullRequestActionResult>;
export async function applyDeliveryRevertEvent(card, number, event): Promise<boolean>;
```

- Sync e webhook fecham pela mesma função local, `recordRevertClosed`, que só escreve se a PR estava aberta.
- `updatePullRequest` reexecuta o updater em conflito de transação, por isso `outcome` e `previous` são reatribuídos a
  cada passada.
- `readSnapshot` e `repositoryOf` (`pull-request-sync.ts:61-99`) vão para `pull-request-snapshot.ts`, sem mudança de
  corpo. O sync importa `syncDeliveryRevert`, e importar de volta dele criaria um ciclo.
- Exportar `actionErrorCode` (`pull-request-actions.ts`), `toCardPullRequest` e `cardUrlOf`
  (`pull-request-open.ts:87,139`). Só o `export` muda.
- `pullRequestSyncedAt` e `pullRequestCheckedAt` do card servem ao revert: a PR da entrega já está mergeada e não é mais
  conferida.
- Mapeamento ao abrir: `permission_denied` → `DELIVERY_REVERT_PERMISSION_MISSING`; `unprocessable` →
  `DELIVERY_REVERT_REJECTED`; resto por `githubErrorCode`.

Corpo da PR:

```markdown
Reverte a PR #12.

Motivo: <texto, quando houver>

Pedido por @<login> no agent-board.

---

Card: <url, quando NEXT_PUBLIC_APP_URL existir>
```

**Pontos de chamada**

```diff
 // pull-request-webhook.ts, applyToCard
-    const card = await cardRepository.findByPullRequest(board.id, number);
-    if (card === null) { return false; }
+    const match = await cardRepository.findByPullRequest(board.id, number);
+    if (match === null) { return false; }
+    const { card } = match;
+    if (match.target === "revert") {
+        return await applyDeliveryRevertEvent(card, number, event);
+    }

 // openPullRequestNumbersAt: também o número de deliveryRevert.pullRequest aberta nessa cabeça

 // pull-request-sync.ts, reconcilePullRequests
-    const cards = (await cardRepository.listByStage(board.id, stage.key)).filter(needsCheck)
+    const [staged, reverts] = await Promise.all([listByStage(...), listOpenReverts(board.id)]);
     // os dois juntos, ordenados por pullRequestCheckedAt, com o mesmo teto de 5
     // card de revert vai para syncDeliveryRevert e não entra no retorno

 // pull-request-base-checks.ts:43
-        if (!baseChecksWatching(...)) {
+        if (isDeliveryReverted(card) || !baseChecksWatching(...)) {

 // card-sync.ts:527
+                  keepDone: card ? keepsRevertedInDone(card) : false,
```

**Linha do tempo** (`pull-request-events.ts`, autor `agent-board`, tipo `update`, como as demais ações da PR):

```ts
revertOpened: (delivery, revert, login, base, reason) =>
    `@${login} pediu o revert da PR #${delivery}. PR #${revert} aberta contra ${base}.` + (reason ? ` Motivo: ${escapeMarkdownInline(reason)}` : ""),
revertFailed: (delivery, login, code) =>
    `@${login} pediu o revert da PR #${delivery}, mas o GitHub não abriu a PR (\`${code}\`).`,
revertMerged: (delivery, revert, login, requestedBy) =>
    `PR de revert #${revert} mergeada por @${login}. A entrega da PR #${delivery} foi revertida, a pedido de @${requestedBy}.`,
revertClosed: (delivery, revert, login) =>
    `PR de revert #${revert} fechada sem merge por @${login}. A entrega da PR #${delivery} continua valendo.`,
```

O registro de atividade do board (`BOARD_ACTIVITY_KINDS`) não muda: ele guarda configuração e membros, e o merge de PR
também não aparece lá. Nenhum tipo novo de notificação.

### 10.4 App

```
boards/(components)/RevertDeliveryButton.tsx        botão + diálogo
boards/(components)/RevertDeliveryDialog.tsx        formulário e dependentes
boards/(components)/CardDeliveryRevert.tsx          painel "PR de revert"
boards/(validations)/revertDeliveryFormSchema.ts    motivo: opcional, até 300
```

- `CardPullRequest.tsx`: exportar `PullRequestDetails`, `ActionButton`, `PullRequestSync` e `mergeabilityText`; botão no
  fim do painel quando não há `baseCheckFailure`. `CardDeliveryRevert` importa daqui e é montado pelo
  `CardDetailClient`, sem ciclo de import.
- `useBoardCardCrud.tsx`: `revertDeliveryMutation`, `mergeDeliveryRevertMutation` e `syncDeliveryRevertMutation`. A
  cabeça esperada do merge vem de `card.deliveryRevert.pullRequest.headSha`. `pullRequestOptions` recebe o card; a de
  revert recebe `{ card, reason }`, então o `onSettled` precisa aceitar os dois.
- `BoardCardItem.tsx:185-207`, `BoardListView.tsx:125-150`, `FlowDeliveries.tsx`: selo. O retorno antecipado de
  `CardStatusBadges` para card em Concluído passa a considerar o revert.

### 10.5 i18n (pt-br, `boards.ts`)

```ts
// board.card
reverted: "Revertida",

// metrics.deliveries
reverted: "Revertida",
revertedNote: "(revertida)",

// cardDetail.pullRequest.revert
revert: {
    action: "Reverter entrega",
    title: "PR de revert",
    requested: "Pedido por @{login} em {when}",
    reason: "Motivo: {reason}",
    requesting: "Abrindo a PR de revert…",
    stalled: "A abertura da PR de revert não terminou. Tente de novo.",
    errorTitle: "Não foi possível abrir a PR de revert",
    originalLink: "Abrir a PR #{number} no GitHub",
    reverted: "A entrega da PR #{number} foi revertida.",
    closed: "A PR de revert foi fechada sem merge. A entrega continua valendo.",
    mergeNote:
        "O board nunca mergeia sozinho. Depois do merge do revert, o card continua em Concluído, marcado como Revertida.",
    mergeDescription:
        "O GitHub faz o {method} de {head} em {base} e desfaz a entrega da PR #{number}. O card continua em Concluído.",
    dialog: {
        title: "Reverter a PR #{number}?",
        description:
            "O board abre no GitHub uma PR que desfaz a PR #{number} em {base}. O merge dela continua manual.",
        dependentsTitle: "Cards que declaram depender deste ({count})",
        dependentsNote: "Eles podem quebrar depois do merge do revert.",
        dependentsEmpty: "Nenhum card declara depender deste.",
        dependentsLoading: "Procurando cards que dependem deste…",
        dependentsError: "Não foi possível conferir quais cards dependem deste.",
        reasonLabel: "Motivo (opcional)",
        reasonPlaceholder: "Ex.: o login parou de funcionar em produção.",
        reasonTooLong: "O motivo passa de {max} caracteres.",
        confirm: "Abrir PR de revert",
        cancel: "Cancelar",
    },
},
```

`apiErrors` (`translations/packages/shared/utils.ts`):

```ts
DELIVERY_NOT_REVERTIBLE: "Só dá para reverter um card concluído pelo merge da PR.",
DELIVERY_ALREADY_REVERTED: "Esta entrega já foi revertida.",
DELIVERY_REVERT_IN_PROGRESS: "O board já está abrindo a PR de revert deste card. Aguarde e confira de novo.",
DELIVERY_REVERT_REJECTED:
    "O GitHub não conseguiu criar o revert. O motivo mais comum é conflito com mudanças que entraram depois. Reverta pela PR original.",
DELIVERY_REVERT_PERMISSION_MISSING:
    "O GitHub App do board não tem permissão para criar este revert. Confira Contents e Pull requests em Read and write. Se a PR mexeu em .github/workflows/, o App pode precisar também de Workflows.",
```

### 10.6 Documentação

- `docs/board/ARCHITECTURE.md`: o revert na etapa de PR, a consulta a mais do reconcile, o campo do `card` e as branches
  do GitHub falso.
- `docs/board/ACCESS.md`: a mutation nas linhas de Contents e Pull requests, o papel da ação e o que se mediu sobre
  Workflows.
- `docs/board/DECISIONS.md`: linha "Revert da entrega", com merge manual e card em Concluído.
- `docs/PRE-PRODUCTION.md`: a conferência das permissões com GitHub real.

### 10.7 Ordem de implementação e commits

1. `feat(kanban-contract): add delivery revert state and rules`
2. `feat(kanban-contract): keep reverted cards in done and mark reverted deliveries`
3. `feat(sdk): add delivery revert actions and dto`
4. `feat(api): add revertPullRequest to the github clients`
5. `feat(api): persist the delivery revert on the card`
6. `feat(api): open, sync and merge the revert pull request`
7. `feat(api): route revert webhooks to the original card`
8. `feat(api): keep reverted cards out of the backlog sync`
9. `feat(internationalization): add delivery revert copy`
10. `feat(app): request a delivery revert from a done card`
11. `feat(app): show the revert pull request and the reverted badge`
12. `docs(board): document the delivery revert`
13. `docs(features): delivery-revert`

Os textos vêm antes do app porque os componentes leem as chaves. O commit 2 torna `reverted` e `revertedLabel`
obrigatórios, então os consumidores (`FlowDeliveries` e as fixtures dela) mudam no mesmo commit ou os dois campos
nascem opcionais. Env nova: nenhuma.

### 10.8 Reuso

| Precisa de | Já existe |
|------------|-----------|
| Aplicar evento e leitura do GitHub à PR | `applyPullRequestEvent`, `applyPullRequestSnapshot` |
| Exigências do merge | `pullRequestActionRefusal("merge")`, `pullRequestRequiresChecks` |
| Gravação concorrente | `cardRepository.updatePullRequest` |
| Adoção de PR existente | `findOpenPullRequest`, no padrão de `openOrAdopt` (`pull-request-open.ts:108`) |
| Rodapé com link do card | `cardUrlOf` |
| Painel, checks e reviews | `PullRequestDetails` |
| Diálogo com motivo | `DiscardCardDialog` como modelo |

## Riscos

- O contrato da mutation não foi conferido na fonte. Um campo errado aparece na primeira chamada real, não no GitHub
  falso.
- A recuperação de uma PR criada e não gravada depende do nome da branch.
- A lista de dependentes cobre só o que as specs declaram, e a confirmação diz isso ("declaram").
- Numa base com deploy automático, o merge do revert publica. A confirmação do merge já vale para isso.
- Card revertido e levado à mão para Tarefas perde o selo. Se rodar de novo na mesma branch, a mudança revertida some da
  PR nova. A spec deixou esse caminho fora do corte.

## 11. Decisões tomadas sem você

| # | Decisão | Regra | Produto |
|---|---------|-------|---------|
| 1 | Com a base quebrada, "Reverter entrega" aparece só ao lado de "Abrir card de correção"; sem isso, no fim do painel da PR. Dois botões iguais no mesmo painel confundiriam. | `spec` | sim |
| 2 | No card revertido, o selo "Revertida" substitui "CI da base falhou", e o bloco da base perde o "Abrir card de correção". O link do check continua como histórico. | `least_impact` | sim |
| 3 | A PR de revert abre pronta para review, mesmo se a etapa abre PRs como rascunho. O corte pede só o merge, e um rascunho exigiria outro botão numa hora de urgência. | `spec` | sim |
| 4 | No painel do revert o board oferece merge e sincronizar. Atualizar com a base e resolver conflito ficam no GitHub. | `spec` | sim |
| 5 | A lista de dependentes traz todos os cards não descartados que declaram a spec em `depends_on`, em qualquer coluna. | `spec` | sim |
| 6 | O revert não gera notificação. Fica na linha do tempo, no painel e no selo. A spec não pede aviso, e `pr_merged` não diria que é um revert. | `least_impact` | sim |
| 7 | O markdown copiado em Números do fluxo traz "(revertida)" ao lado do título, para a lista não anunciar algo que saiu do ar. | `spec` | sim |
| 8 | O motivo tem até 300 caracteres, como o motivo do descarte. | `repo_pattern` | sim |
| 9 | O estado fica num mapa único `deliveryRevert` no card, com a PR no formato `CardPullRequest`. `pullRequest` não muda. | `repo_pattern` | não |
| 10 | O revert guarda o número da PR desfeita. Se o card ganhar outra PR, o revert antigo deixa de valer sem limpeza. | `least_impact` | não |
| 11 | O merge do revert é uma função própria que usa as mesmas regras puras. `runPullRequestAction` e a recusa fora da etapa de PR ficam iguais. | `least_impact` | não |
| 12 | Dois pedidos simultâneos são resolvidos por uma reserva em transação no card, que vence em 2 minutos. | `repo_pattern` | não |
| 13 | Num novo pedido depois de falha, o board procura uma PR aberta na branch `revert-<n>-<branch>` antes de criar outra. Vale só para recuperar o próprio pedido. | `repo_pattern` | não |
| 14 | O reconcile automático também confere reverts abertos, com 1 leitura a mais por minuto por board. Sem isso o merge ficaria travado até alguém sincronizar. | `repo_pattern` | não |
| 15 | O sync não tira de Concluído card com revert aberto ou mergeado, e ele sai das suspeitas de entrega não arquivada. | `spec` | não |
| 16 | Card revertido conta como dependência conforme o status da spec na base. Nenhuma regra nova. | `repo_pattern` | não |
| 17 | O board não acompanha o CI da base no commit do merge do revert e para de acompanhar o da entrega desfeita. | `least_impact` | não |
| 18 | O App não pede a permissão Workflows. Recusa do GitHub vira erro com motivo e link. | `spec` | não |

## Pendências de infraestrutura

- Conferir, num repositório de teste com o GitHub App instalado, se Contents e Pull requests em escrita bastam para
  `revertPullRequest`, e o que acontece com PR que mexeu em `.github/workflows/`.

## Perguntas em aberto

Nenhuma. As ambiguidades viraram decisões da seção 11.
