# Plano: dividir um pedido grande em várias tarefas ligadas

- **Spec:** [`specs/features/request-split-into-specs.md`](../../../../specs/features/request-split-into-specs.md)
- **Branch:** `feat/request-split-into-specs`
- **Modo:** board, sem perguntas. As decisões estão na seção 13, cada uma com a regra usada.

Caminhos abreviados: `BOARDS` = `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards`; `API` =
`apps/api/(shared)`; `CONTRACT` = `packages/kanban-contract/src`.

## Etapa 1: análise

### 1. Contexto

Quem escreve em "Nova tarefa" um pedido com três assuntos recebe uma spec enorme ou uma spec cortada. Separar o
pedido é trabalho manual, e a ordem entre as partes não fica registrada. Com esta feature, a rodada de escrita pode
terminar com uma proposta de divisão. A pessoa marca as partes que quer, e cada uma vira um rascunho ligado ao pedido
original, com o `depends_on` já resolvido.

**Corte de MVP (da spec, sem mudança):**

1. O agente que julga o pedido grande demais pergunta no card se deve dividir, com a divisão como primeira opção.
2. Com o "sim", a etapa devolve de duas a seis partes (título, resumo, pedido completo, dependências) e fecha com
   `success` sem arquivo de spec.
3. O rascunho mostra as partes na ordem, com a dependência e uma caixa de seleção em cada uma.
4. "Criar rascunhos" cria um card por parte marcada, com link para o original. As outras ficam como dispensadas.
5. Cada rascunho passa pela escrita normal, e o `depends_on` sai com os slugs das partes criadas.
6. O card original vai para Descartados com "Dividido em N tarefas" e os links.
7. Parte que depende de outra não marcada avisa antes da criação.
8. Clique duplo não repete cards; só quem dispara etapas cria.

**Fora de escopo (da spec):** card de épico com progresso; branch de épico; dividir spec aprovada ou em Análise; criar
sem clique; dividir dentro de ciclo ou em proposta aceita sem refinamento. Também ficam fora: editar título, texto ou
ordem de uma parte na tela; desfazer a divisão; botão "Rodar de novo" num rascunho com divisão pronta (seção 13, D15).

**Apps impactados:** `packages/kanban-contract`, `packages/sdk`, `apps/api`, `apps/app`,
`packages/internationalization`, `kit/`, `.claude/` e `docs/board/`. O runner não muda.

**Papel no board:** ver as partes exige acesso ao board. Criar exige `trigger` (`operator` ou acima,
`CONTRACT/roles.ts:47`).

**Dependências externas e env:** nenhuma nova. A checagem de slug usa o GitHub App que já existe.

### 1.1 Conferência da spec contra o código

| Afirmação da spec | No código | Situação |
|---|---|---|
| `agentContract.ts:78`: sugestão com título e texto de até 1.000 | `CONTRACT/agentContract.ts:78-81`, limites em `:32-34` | Correto |
| `agentContract.ts:149`: proposta com slug, spec e dependências | `CONTRACT/agentContract.ts:149-165` | Correto |
| `discovery-accept.ts:39` e `suggestion-draft.ts:41` criam rascunho com proteção de clique duplo | `API/lib/suggestion-draft.ts:41-143`; `API/lib/discovery/discovery-accept.ts:82-124` | Correto |
| `spec-draft.ts:354`: aprovar copia `depends_on` | `API/lib/spec-draft.ts:354` | Correto |
| `agent-tools.ts:116`: `success` exige arquivo válido | função em `API/lib/agent-contract/agent-tools.ts:116-148`, chamada em `:154-163` | Correto |
| `card.repository.ts:749`: descartar rascunho tira do quadro | `API/repositories/card.repository.ts:749-772` (soft delete) | Correto |
| `cardDiscard.ts:77`: Descartados recusa card em Rascunhos | `CONTRACT/cardDiscard.ts:77-79` | Correto |
| Reabrir leva à etapa de origem ou a Tarefas | `CONTRACT/cardDiscard.ts:114-128` | Correto |

### 1.2 Quem supõe que `success` na etapa `spec` deixa uma spec

| Consumidor | Hoje | O que muda |
|---|---|---|
| `completeStage` (`agent-tools.ts:154-163`) | lê o arquivo e recusa sem ele | com `split`, valida a divisão no lugar do arquivo |
| `draftStatus` (`CONTRACT/specAuthoring.ts:88-105`) | `success` vira `ready` | novo estado `split` |
| `canApproveSpec` (`specAuthoring.ts:108-116`) | verdadeiro depois de `success` | falso com divisão pendente |
| `approveDraft` (`card.repository.ts:673-709`) | na transação confere faixa, run, pergunta e estado | confere também a divisão pendente |
| `checkDraftApprovable` (`spec-draft.ts:302-310`) | usa `canApproveSpec` | nada; herda a regra e responde `CARD_SPEC_NOT_READY` |
| `DraftSpecPanel` (`BOARDS/(components)/SpecDraftDetail.tsx:66-141`) | mostra "ainda não gravou o rascunho" | dá lugar ao painel das partes |
| `ApproveSpecButton`, `approveHintOf` (`SpecDraftActions.tsx:23-65`) | `default` diz "não houver perguntas abertas" | não é renderizado com divisão pendente |
| `DraftCardControls` (`DraftCardControls.tsx:63-85`) | "Aprovar" e "Ler" no estado `ready` | botão "Ver partes" no estado `split` |
| `VARIANT_OF` (`draftCardStatus.ts:7-16`), `OF_DRAFT` (`turnActor.ts:27-33`), `drafts.status` (i18n) | `Record` exaustivo | não compilam até ganhar `split` |
| `BoardListView.tsx:112-125` | selo por `draftStatusBadge` | nada; herda o selo |
| `SpecSection` e `CardDetails` (`CardDetailClient.tsx:212-397`) | num card em Descartados mostram "spec não encontrada" e link para o arquivo | card dividido mostra as partes e esconde a linha da spec |
| `cardRunActions` (`CONTRACT/run.ts:391-424`) | rascunho com última run `success` não oferece "Rodar de novo" | nada (D15) |
| `planSpecCompletion` (`API/lib/orchestrator/decide.ts:609-655`) | `success` deixa o card `idle` em Rascunhos | nada; a divisão é um campo a mais na mesma escrita |
| Sincronização do backlog (`API/lib/card-sync.ts:331-335`) | card de origem `board` não vira órfão | nada |
| Notificação de fim de etapa (`API/lib/board-notifications.ts:222-262`) | `success` avisa `stage_finished` | nada; o aviso vale também para a divisão |
| Runner (`apps/runner/src/run-job.ts:374`, `:861`) | só chama `complete_stage` para fechar em nome do agente | nada; ele não confere se houve commit |

### 1.3 Outros fatos que o plano usa

- **MCP e HTTP passam pelo mesmo núcleo.** `mcpToolList` deriva o schema do contrato, e a descrição da ferramenta fica
  em `API/lib/agent-contract/mcp.ts:94-95`. O runner não tem cópia do schema.
- **A coluna Rascunhos ordena por `createdAt` decrescente e, no empate, pelo slug**
  (`BOARDS/(components)/groupCardsByColumn.ts:50-52`, `:100-104`). Três cards criados no mesmo instante sairiam em
  ordem alfabética, e o primeiro sinal de pronto da spec pede "na ordem certa".
- **"Novo ciclo" já avisa.** `cycleDependencyWarnings` (`CONTRACT/cycle.ts:370-399`) devolve `not_delivered` quando a
  dependência não está entregue nem escolhida. Basta o `depends_on` chegar certo ao card.
- **Escrita na coleção `card` só nos repositórios listados**, conferida por
  `apps/api/__tests__/boardRevisionWriters.test.ts`. O método novo fica em `card.repository.ts`.
- **`CARD_ACTION_GROUP` é um `Record` exaustivo** (`CONTRACT/flowMetrics.ts:36-52`): ação nova não compila sem grupo.
- **O corpo das ferramentas tem teto de 100 KiB** (`API/lib/parse-request-json.ts:6`).

**Referências não lidas:** a página do Copilot citada na spec. Ela sustenta a decisão de produto, já tomada, e não
muda o desenho.

### 2. Dados (Firestore)

Coleção `card`. Sem coleção, índice, consulta ou regra nova.

**Campo novo no card original: `split`**

| Campo | Tipo | Default | Por quê |
|---|---|---|---|
| `split` | objeto ou `null` | ausente = `null` | a proposta da última rodada e o que a pessoa decidiu |
| `split.runId` | string | - | a tela manda este id de volta; se outra rodada trocou a divisão, a API recusa |
| `split.parts[]` | `{ slug, title, summary, request, dependsOn, status, draftSlug }` | `status: "pending"`, `draftSlug: null` | o array guarda a ordem; `slug` e `dependsOn` são os sugeridos pelo agente |
| `split.decidedAt`, `split.decidedBy` | `Timestamp`, `{ userId, login }` | `null` | preenchidos juntos quando os rascunhos nascem |

`status` ∈ `pending` · `created` · `dismissed`.

**Campo novo no card criado: `request.split`**

| Campo | Tipo | Por quê |
|---|---|---|
| `cardSlug`, `cardTitle` | string | link para o original; o título é copiado, como em `request.followup` |
| `part`, `total` | número | "Parte 2 de 3", contada entre as criadas |
| `dependsOn` | `{ slug, title }[]` | slugs finais das partes criadas de que esta depende |
| `missing` | string[] | títulos das dependências não marcadas |

O card criado grava também `order` com a posição entre as partes. Hoje todo rascunho nasce com `order: 0`
(`spec-draft.ts:230`), e só a fila de Tarefas usa o campo.

Nomes considerados: `split` ou `division`; `missing` ou `skippedDependencies`. Ficam os curtos.

**Por que no card e não no evento `report`:** aprovar, criar e reabrir precisam da divisão dentro da transação que já
lê o card, e a tela já recebe o card. No evento, cada uma dessas regras leria a linha do tempo.

**Tamanho:** uma parte tem até 140 + 400 + 4.000 caracteres, e seis somam 27.240. O pedido de um card já leva até
10.000 caracteres na lista (`CONTRACT/specAuthoring.ts:31`). Depois da decisão, o DTO deixa de mandar `request` de
cada parte, porque o texto já está no card criado.

**Quem escreve `split`:** a transação que fecha a run (`applyCompletion`,
`API/repositories/run.repository.ts:984-1077`) e a transação que cria os rascunhos. Uma rodada seguinte com `success`
e sem partes grava `split: null`; `failed` e `needs_input` não mexem nele.

**Dados existentes:** card sem o campo lê como `null`. Sem backfill.

### 3. Contrato

#### 3.1 `complete_stage.split`

Campo opcional, lista de 2 a 6 partes:

| Campo | Limite | Observação |
|---|---|---|
| `slug` | `proposalSlugSchema` (kebab-case, até 140) | referência entre partes e sugestão de nome; o final pode ganhar `-2` |
| `title` | 1 a 140 | `PROPOSAL_TITLE_MAX` |
| `summary` | 1 a 400 | `PROPOSAL_SUMMARY_MAX` |
| `request` | 1 a 4.000 | pedido completo da parte |
| `dependsOn` | até 5 slugs de partes anteriores | default `[]` |

O teto de 4.000 cabe no corpo: seis pedidos e um `summary` de 20.000 caracteres, todos com dois bytes por caractere,
dão 88.000 bytes de 102.400.

As partes vão na ordem de entrega. Cada dependência aponta para uma parte **anterior** da lista. Essa regra única
cobre ciclo, autorreferência e ordem trocada.

#### 3.2 Onde vale e o que a API responde ao agente

Conferido em `completeStage`, antes de gravar o relatório. A run continua aberta em toda recusa, como nas recusas do
rascunho de spec.

| `error.code` | Status | Quando | `detail` |
|---|---|---|---|
| `VALIDATION_FAILED` | 400 | menos de 2 ou mais de 6 partes, campo fora do limite | - |
| `AGENT_SPLIT_NOT_ALLOWED` | 409 | `split` fora do lugar | `{ reason }`: `outcome` (não é `success`), `stage` (não é a escrita de um rascunho), `cycle`, `unrefined_proposal` (`request.proposal.refine === false`) |
| `AGENT_SPLIT_NOT_CONFIRMED` | 409 | nenhuma pergunta da etapa `spec` deste card foi respondida | - |
| `AGENT_SPLIT_INVALID` | 422 | slug repetido, dependência desconhecida ou não anterior | `{ reason, slug, dependency? }`: `duplicate_slug`, `unknown_dependency`, `dependency_not_before` |

A API sabe que alguém respondeu a uma pergunta, mas não lê se a resposta foi "sim" à divisão. Quem segura o caso de
um agente que entendeu errado é o clique em "Criar rascunhos".

Em execução de descoberta, auditoria ou preparo, `split` é ignorado, como já acontece com `result`
(`docs/board/CONTRACT.md:84`).

#### 3.3 `get_card`

`request.split` traz `cardSlug`, `cardTitle`, `part`, `total`, `dependsOn` (`{ slug, title }[]`) e `missing`. A API
tira de `dependsOn` a dependência cujo card foi apagado ou está em Descartados.

#### 3.4 Regras puras em `@repo/kanban-contract`

Arquivo novo `requestSplit.ts`: tipos, limites, schemas, `splitProblem`, `hasPendingSplit`, `splitDraftsRefusal`,
`unselectedDependencies` e `splitDiscardReason`. Código na seção 10.1.

- `draftStatus` devolve `split` no lugar de `ready` quando há divisão pendente.
- `canApproveSpec` devolve falso com divisão pendente.
- `cardReopenRefusal` devolve `CARD_SPLIT_NOT_REOPENABLE` quando `split.decidedAt` existe.
- `CARD_ACTIONS` ganha `spec_split`, com grupo `approval`, igual a `approve_spec` e `discard_spec`.

#### 3.5 `@repo/sdk`

- `CardDTO.split?: CardSplitDTO | null` e `CardRequestDTO.split?: CardSplitOriginDTO | null`. Opcionais, como
  `stageResults` e `coverImage` (`packages/sdk/src/types/board/card.ts:145-154`): o app novo tolera a API antiga, e os
  fixtures existentes seguem compilando.
- `CreateSplitDraftsRequest` e `SplitDraftsResultDTO = { card, drafts, notQueued }`.
- `boardCard.createSplitDrafts(boardId, slug, body)`.

**Quem quebra na compilação:** `VARIANT_OF`, `OF_DRAFT`, `drafts.status`, `timeline.actions`, `CARD_ACTION_GROUP` e os
`Record` de teste em `packages/kanban-contract/__tests__/flowMetrics.test.ts:88` e
`apps/app/__tests__/cardEventItemAction.test.tsx:78`.

### 4. API

#### 4.1 Fechar a rodada com partes

`completeStage` bifurca: com `split`, chama `refuseSplit`; sem `split`, segue `refuseUnapprovableDraft`. Depois passa
as partes a `completeRun`, que as entrega a `runRepository.finishOnCard`. `applyCompletion` grava `split` no mesmo
`transaction.update` que fecha a run (`run.repository.ts:1039-1055`), ao lado de `stageResultPatch`.

#### 4.2 Rota

| Método e caminho | Guard | Arquivo |
|---|---|---|
| `POST /boards/[id]/cards/[slug]/split` | `requireBoardApi("trigger")` | `apps/api/app/(routes)/boards/[id]/cards/[slug]/split/route.ts` |

Corpo: `{ "runId": "…", "slugs": ["…"] }`, com 1 a 6 slugs sugeridos, sem repetição.

Ordem da rota, igual à de `suggestions/draft/route.ts:29-101`: corpo e schema; executor; GitHub App; card pelo slug
no board; `createSplitDrafts`; ação na linha do tempo; resposta 201.

#### 4.3 Criação

`createSplitDrafts` (`API/lib/split-drafts.ts`, novo):

1. Recusa cedo com `splitDraftsRefusal(card, runId)`. Slug pedido que não está nas partes responde
   `CARD_SPLIT_CHANGED`.
2. Resolve o slug final de cada parte marcada, na ordem, com `slugCandidates` e `isDraftSlugFree`
   (`spec-draft.ts:88-131`), pulando os já escolhidos neste lote. Aqui há leitura no GitHub, então fica fora da
   transação. Sem candidato livre: `SPEC_DRAFT_SLUG_UNAVAILABLE`.
3. Monta os documentos com `newDraftDocument`: texto `"<título>\n\n<pedido>"`, anexos do original, `request.split` e
   `order`.
4. `cardRepository.splitDraft`: **uma transação** lê o original e as referências novas, repete a recusa, cria todos os
   cards, marca as partes, leva o original a Descartados e sobe a revisão do board uma vez.
5. Se um slug foi ocupado entre os passos 2 e 4, a transação não escreve nada e o passo 2 recomeça, até três vezes.
6. Depois do commit, `triggerStage` para cada card, na ordem, com `trigger: "drag"`. Falha de um não impede os outros:
   o card fica em Rascunhos, parado, e "Rodar de novo" aparece (`CONTRACT/run.ts:398-401`).

| Risco da spec | Como fica |
|---|---|
| Clique duplo, duas abas, duas pessoas | a segunda transação lê `decidedAt` e responde `409 CARD_SPLIT_ALREADY_DECIDED` |
| Falha no meio da criação | ou todos os cards marcados existem, ou nenhum; a divisão continua disponível para tentar de novo |
| Original em Descartados antes da hora | sai na mesma transação que cria os cards |
| Falha na fila | cards criados e ligados; a resposta diz quantos não começaram |
| Slug sugerido diferente do final | `dependsOn` é montado depois de resolver todos os slugs |

A spec descreve uma criação parcial, em que as partes criadas ficam e as outras voltam. A transação única elimina esse
estado, e a reserva com devolução de `suggestion-draft.ts:59-114` fica desnecessária.

**Limites:** até seis cards, o original e o board, oito documentos na transação. Cada documento fica longe de 1 MiB.

**Anexos:** os cards novos apontam para os mesmos objetos do original. `get_attachment` só procura nos anexos do
próprio card (`agent-tools.ts:203-212`), então a referência precisa estar em cada um. A rotina de
retenção apaga prints das etapas, não anexos de pedido (`API/lib/artifact-retention.ts:104`).

#### 4.4 Card original

Vai direto a Descartados, com `discard = { reason: "Dividido em 3 tarefas", stageKey: null, by: pessoa, at, pending:
false, recorded: null }`. Não passa por `discardCardByPerson` (`API/lib/card-discard.ts:28-98`), porque
`cardDiscardRefusal` recusa rascunhos e porque `discard.via` rodaria uma etapa para registrar o descarte de uma ideia
que não foi descartada.

A branch continua no GitHub, se existir, como no descarte de rascunho. O id do card continua ocupado, então nenhum
card novo pega o slug (`card.repository.ts:640-647`).

"Reabrir" some do card (`CardDiscardBanner.tsx:47-49`) e do menu (`CardMoveMenu.tsx:128-135`), porque os dois usam
`cardReopenRefusal`. A API usa a mesma função dentro da transação (`card.repository.ts:556-559`) e responde
`409 CARD_SPLIT_NOT_REOPENABLE`.

"Descartar rascunho" continua disponível com a divisão pendente e recusa todas as partes de uma vez.

#### 4.5 Garantia do `depends_on`

O kit manda o agente copiar `request.split.dependsOn`. A API confere: no `success` de um rascunho com `request.split`,
o frontmatter precisa ter todos os slugs vivos de `dependsOn`. Se faltar, responde `422 AGENT_SPEC_DRAFT_INVALID` com
`detail: { path, ref, reason: "depends_on_missing", slugs }`. O agente corrige com a run aberta. Dependências a mais
são aceitas.

"Vivo" é o card que existe, não foi apagado e não está em Descartados. `get_card` e a checagem usam a mesma função,
para o agente não receber uma lista e ser cobrado por outra.

Dependência não marcada fica fora de `depends_on`: o slug não existe, e o ciclo avisaria "desconhecida" para sempre.
O agente recebe o título em `missing` e cita a lacuna na spec.

#### 4.6 Erros da rota

| `error.code` | Status | Quando | `apiErrors` |
|---|---|---|---|
| `VALIDATION_FAILED` | 400 | corpo inválido, lista vazia, slug repetido | existe |
| `CARD_NOT_FOUND` | 404 | slug fora do board ou card apagado | existe |
| `CARD_NOT_DRAFT` | 409 | card já saiu de Rascunhos sem ter sido dividido | existe |
| `CARD_SPLIT_NOT_READY` | 409 | sem divisão pendente, run ativa, pergunta aberta ou última rodada sem `success` | **novo** |
| `CARD_SPLIT_CHANGED` | 409 | `runId` de outra rodada ou slug que não está nas partes | **novo** |
| `CARD_SPLIT_ALREADY_DECIDED` | 409 | os rascunhos já foram criados | **novo** |
| `SPEC_DRAFT_SLUG_UNAVAILABLE` | 409 | nenhum dos nove candidatos de uma parte está livre | existe |
| `RUN_NO_CREDENTIAL_FOR_STAGE`, `RUN_EXECUTOR_UNAVAILABLE` | 409, 503 | ninguém executa a escrita | existem |
| erros do GitHub | 502/503 | `githubErrorResponse`, App não configurado | existem |
| guard | 401/403 | sem sessão, papel abaixo de `trigger` | existem |

Na rota de reabrir: `CARD_SPLIT_NOT_REOPENABLE`, 409, **novo**. Os três códigos `AGENT_SPLIT_*` também precisam de
texto: `apps/api/__tests__/apiErrorCodesTranslated.test.ts` cobra todo código da API.

### 5. Front

Sem rota nova. Tudo em `BOARDS`.

**Telas:**

- `Rascunho com divisão pendente · as partes do pedido · estados: carregando (esqueleto do card), pendente com
  seleção, nenhuma marcada (botão desligado), dependência fora (aviso), criando (botão em loading, caixas travadas),
  erro (toast e releitura), só leitura (viewer), cheio (6 partes com texto longo)`
- `Card original em Descartados · o destino de cada parte · estados: criada com link, dispensada`
- `Rascunho criado · a origem e a ordem · estados: sem dependência, com dependência, com dependência fora`

**`SplitPartsPanel`** (novo) ocupa a aba "Tarefa" no lugar de `DraftSpecPanel` quando `draftStatus(card) === "split"`:

- `Card` com `h2` "Divisão do pedido" e uma frase de contexto;
- `ol` com uma linha por parte: `Checkbox` com `Label` (o título), resumo, "Depende de: {títulos}" e "Ver pedido
  completo" num `Collapsible`. Todas começam marcadas;
- aviso `Alert` com `role="status"` quando uma parte marcada depende de outra desmarcada, no molde de
  `CycleDependencyWarnings.tsx:16-43`. Ele não trava o botão;
- "Criar 3 rascunhos" e, abaixo, "A escrita de cada tarefa começa em seguida: 3 execuções.". Os dois números seguem a
  seleção. Com nenhuma marcada, o botão desliga e o texto diz o que fazer;
- viewer vê a lista sem caixas e sem botão.

Título, resumo e pedido são dado do agente: texto React puro com `whitespace-pre-wrap break-words`, como em
`SuggestionList.tsx:71-83`, nunca `SpecMarkdown`.

**`SplitResultList`** (novo) aparece no card original decidido, no lugar de `SpecSection`, com "Rascunho criado" e link
ou "Dispensada". O link leva a `boards.card(boardId, draftSlug)`. `CardDetails` esconde a linha da spec nesse card.

**`SplitOrigin`** (novo), ao lado de `FollowupOrigin` em `SpecDraftDetail.tsx:214-220` e `RequestPanel.tsx:31-37`:
"Parte 2 de 3 de {título}" com link; "Depende de" com links; "Ficou fora da divisão: {títulos}" quando há `missing`.

**Quadro:** `DraftCardControls` mostra "Ver partes" no estado `split`. Num rascunho nascido de divisão, a linha de
origem vira "Parte 2 de 3 · depende de {títulos}", para a ordem aparecer sem abrir o card.
`newestFirst` (`groupCardsByColumn.ts:50-52`) desempata por `order` antes do slug.

**Hook:** `createSplitDraftsMutation` em `useSpecDraftCrud.tsx`. Sucesso grava o card original no cache, invalida
cards e eventos e mostra o toast. Erro mostra o texto do `apiErrors` e invalida o card, porque outra pessoa pode ter
decidido antes.

**Foco e leitor de tela:** depois de criar, o painel desmonta e o card passa ao layout de Descartados. `CardPageBody`
lembra que a divisão estava pendente nesta montagem e pede foco ao título de `SplitResultList` (`tabIndex={-1}`).

**Direção visual:** sem tela nova. Usa `Card`, `Checkbox`, `Label`, `Alert`, `Collapsible`, `Badge` e `Button` do design
system, dentro da direção da `design-overhaul`, sem animação nova. Não houve busca de referência visual, e
`docs/design/` não tem desenho desta tela.

### 6. i18n (pt-br)

A interface chama a spec de "tarefa" (`boards.ts:750-829`). Chaves novas em
`packages/internationalization/translations/apps/app/pages/common/boards.ts`:

```ts
drafts: {
  status: { split: "Divisão proposta" },
  card: {
    seeParts: "Ver partes",
    partOf: "Parte {part} de {total}",
    partOfDepending: "Parte {part} de {total} · depende de {titles}",
  },
  split: {
    title: "Divisão do pedido",
    description:
      "O agente separou o pedido em {count} partes, na ordem de entrega. Marque as que viram rascunho; as outras ficam dispensadas.",
    dependsOn: "Depende de: {titles}",
    showRequest: "Ver pedido completo",
    warningTitle: "Dependência fora da seleção",
    warning: "{part} depende de {dependency}, que não está marcada.",
    create: "Criar {count} rascunhos",
    createOne: "Criar 1 rascunho",
    runs: "A escrita de cada tarefa começa em seguida: {count} execuções.",
    runsOne: "A escrita da tarefa começa em seguida: 1 execução.",
    noneSelected:
      "Marque pelo menos uma parte. Para não seguir com nenhuma, descarte o rascunho.",
    created: "{count} rascunhos criados. A escrita já entrou na fila.",
    createdOne: "1 rascunho criado. A escrita já entrou na fila.",
    createdNotQueued:
      "Rascunhos criados, mas a escrita não começou em {count}. Abra o rascunho e rode de novo.",
    resultTitle: "O pedido virou estas tarefas",
    draftCreated: "Rascunho criado",
    dismissed: "Dispensada",
    origin: "Parte {part} de {total} de {title}",
    originDependsOn: "Depende de:",
    originMissing: "Ficou fora da divisão: {titles}",
  },
},
cardDetail: { timeline: { actions: {
  spec_split: "{login} dividiu o pedido em tarefas",
} } },
```

Em `translations/packages/shared/utils.ts` (`apiErrors`):

```ts
AGENT_SPLIT_NOT_ALLOWED:
  "A divisão só vale no fim com sucesso da escrita de um rascunho, fora de ciclo e de proposta aceita sem refinamento.",
AGENT_SPLIT_NOT_CONFIRMED:
  "Ninguém respondeu se o pedido deve ser dividido. Pergunte no card antes de mandar as partes.",
AGENT_SPLIT_INVALID:
  "As partes se repetem ou estão fora de ordem. Cada dependência precisa apontar para uma parte anterior.",
CARD_SPLIT_NOT_READY:
  "Não há divisão pronta neste rascunho. Espere a rodada terminar e tente de novo.",
CARD_SPLIT_CHANGED: "A divisão mudou desde que você abriu o card. Confira as partes de novo.",
CARD_SPLIT_ALREADY_DECIDED: "Os rascunhos desta divisão já foram criados.",
CARD_SPLIT_NOT_REOPENABLE:
  "Este pedido foi dividido em outras tarefas e não reabre. Abra uma das partes ou crie uma tarefa nova.",
```

### 7. Autorização e segurança

- `requireBoardApi("trigger")` resolve o papel efetivo. A tela só esconde caixas e botão.
- O card é achado pelo slug dentro do board. O corpo só traz `runId` e slugs, conferidos contra o documento.
- O texto das partes vem de um agente que leu conteúdo não confiável. No painel é texto puro. No card novo vira
  `request.text`, que `RequestPanel` mostra com `SpecMarkdown`, como no pedido digitado e na sugestão aceita. O agente
  o recebe como dado (regra 16).
- Quem escreve um pedido malicioso pode induzir uma divisão, mas não cria card: faltam a resposta de alguém com
  permissão, o clique e o teto de seis.
- Segredos, regras do Firestore e rate limit não mudam.

### 8. Testes

Os testes ficam no unitário ou na rota com repositório falso. Só a transação pede emulador.

| Nível | Arquivo | O que prova |
|---|---|---|
| contrato | `packages/kanban-contract/__tests__/requestSplit.test.ts` (novo) | `splitProblem` aceita ordem válida e acusa slug repetido, dependência desconhecida, posterior e de si mesma; `unselectedDependencies`; `splitDraftsRefusal` em cada estado; motivo no singular e no plural |
| contrato | `agentContract.test.ts` | aceita 2 e 6 partes; recusa 1, 7, título de 141, pedido de 4.001 e slug fora do kebab-case |
| contrato | `specAuthoring.test.ts` | `split` no lugar de `ready`; run ativa, pergunta e falha vencem; `canApproveSpec` falso; card sem o campo se comporta como hoje |
| contrato | `cardDiscard.test.ts`, `flowMetrics.test.ts`, `kitSync.test.ts` | card dividido não reabre e outro descartado reabre; grupo da ação; digest 10 |
| mapper | `apps/api/__tests__/cardMapper.test.ts` | `split` e `request.split` lidos, ausentes viram `null`, parte inválida descartada; o DTO decidido não leva `request` |
| rota do agente | `agentToolsRoutes.test.ts` | com partes fecha sem ler o GitHub e grava `split`; cada recusa da seção 3.2 mantém a run aberta; `success` sem partes limpa a divisão; `failed` preserva; `depends_on` incompleto responde 422 com `slugs`; dependência descartada não é cobrada |
| rota do agente | `agentMcp.test.ts` | `tools/list` traz `split` com `minItems` 2 e `maxItems` 6 |
| lib | `apps/api/__tests__/splitDrafts.test.ts` (novo) | slug ocupado vira `-2` e o `dependsOn` do irmão usa `-2`; dois sugeridos que colidem no lote; dependência não marcada vai para `missing`; texto, anexos, `part`, `total` e `order`; colisão na transação tenta de novo; `triggerStage` que recusa ou lança conta em `notQueued` |
| rota | `apps/api/__tests__/cardSplitRoutes.test.ts` (novo) | 201 com original e cards; cada erro da seção 4.6; sem executor nada muda; viewer 403; uma ação `spec_split` |
| rota | `cardDiscardRoutes.test.ts`, `specApprovalRoutes.test.ts` | reabrir card dividido e aprovar com divisão pendente respondem 409 |
| emulador | `specDraftRepository.emulator.test.ts` | duas chamadas simultâneas de `splitDraft`: uma vence e existem só os cards dela; id ocupado não deixa nenhum card criado. O repositório falso não prova a transação real |
| componente | `apps/app/__tests__/splitPartsPanel.test.tsx` (novo) | ordem, seleção, contagem, aviso, nenhuma marcada, viewer, `onCreate` com os slugs na ordem, texto com markdown aparece literal |
| componente | `specDraftDetail`, `draftCardControls`, `requestPanel`, `cardEventItemAction` | painel no lugar do botão de aprovar; "Ver partes"; origem com link; texto da ação |
| lógica | `groupCardsByColumn.test.ts` | mesmo `createdAt` ordena por `order` |
| hook | `useSpecDraftCrud.test.tsx` | chama o SDK, invalida e escolhe o toast |

`fakeCardRepository.ts` ganha `splitDraft`.

### 8.1 O que o `/test` vai percorrer

Preparo no emulador (`docs/SETUP.md:547-566`): `pnpm emulators`, `pnpm seed`, `pnpm dev`. Como o executor de teste
encerra a run sozinho, use o roteiro `silent` no rascunho e feche a etapa à mão.

1. Crie uma tarefa pela tela. Com o token de `agent-token`, chame `ask` e `complete_stage` com `needs_input`. Responda
   na tela, emita outro token e chame `complete_stage` com `success` e três partes, a segunda e a terceira dependendo
   da primeira.
2. No quadro, o rascunho mostra "Divisão proposta" e "Ver partes", sem "Aprovar tarefa".
3. No card, as três partes aparecem na ordem, marcadas, com "Criar 3 rascunhos" e "3 execuções".
4. Desmarque a primeira: aviso para a segunda e a terceira, contagem em 2, botão ligado. Desmarque todas: botão
   desligado com a explicação.
5. Marque a primeira e a segunda e crie. O original vai para Descartados com "Dividido em 2 tarefas", dois links e uma
   dispensada, sem "Reabrir" no card nem no menu.
6. Em Rascunhos, "Parte 1 de 2" fica acima de "Parte 2 de 2 · depende de …". O segundo tem link para o original e para
   o primeiro.
7. Clique duplo em "Criar", ou duas chamadas simultâneas à rota, em outra divisão: um conjunto de cards e um 409.
8. `get_card` do segundo rascunho traz `request.split.dependsOn` com o slug final. `complete_stage` com uma spec sem
   esse slug responde 422.
9. Aprove os dois rascunhos e abra Novo ciclo só com o segundo: aparece o aviso de dependência não entregue.
10. Como viewer: partes visíveis, sem caixa nem botão; a rota responde 403.
11. Só com teclado: Tab chega a cada caixa, espaço alterna, o foco vai ao título do resultado depois de criar.

Claro, escuro, 1280 px e 390 px nos passos 3, 4, 5 e 6, com uma divisão de seis partes de texto longo. Rode `critique`
e `audit` do `impeccable` no painel.

Só com um agente de verdade: se o `/spec` reconhece um pedido grande e deixa o pequeno sem pergunta. Rode `claude -p`
no modo local com um pedido de três assuntos e um de um só. Sem agente disponível, registre como não medido.

### 9. Critérios de aceite

- [ ] **CA1. A etapa termina com partes e sem arquivo**
  Num rascunho em que alguém já respondeu a uma pergunta da etapa `spec`, `complete_stage` com `success` e 2 a 6 partes
  responde `{ ignored: false }` sem arquivo na branch. A API não lê o GitHub, e o card fica em Rascunhos com
  `split.parts` na ordem enviada. Com 1 ou 7 partes a resposta é `400 VALIDATION_FAILED` e a run continua aberta.

- [ ] **CA2. Sem resposta de alguém não há divisão**
  Sem nenhuma resposta na etapa `spec`, a chamada recebe `409 AGENT_SPLIT_NOT_CONFIRMED`. Dentro de um ciclo, com
  `request.proposal.refine: false`, em outra etapa ou com outro `outcome`, recebe `409 AGENT_SPLIT_NOT_ALLOWED` com o
  motivo no `detail`. Nada é gravado no card, nem o relatório.

- [ ] **CA3. A ordem das partes é coerente**
  Slug repetido, dependência que não existe e dependência que aponta para a própria parte ou para uma posterior
  respondem `422 AGENT_SPLIT_INVALID` com `reason` e `slug`. Um ciclo entre partes cai nesta regra, porque uma das
  pontas aponta para frente.

- [ ] **CA4. O rascunho mostra as partes**
  O painel lista as partes na ordem, com título, resumo, pedido completo recolhido e "Depende de". Todas começam
  marcadas. Texto com markdown ou HTML aparece literal. O viewer vê a lista sem caixas e sem botão.

- [ ] **CA5. A tela diz quanto o clique custa**
  O botão e a frase abaixo dele mostram a quantidade marcada, com singular para uma. Com nenhuma, o botão desliga e a
  tela sugere descartar o rascunho.

- [ ] **CA6. Dependência fora da seleção avisa**
  Desmarcar uma parte mostra uma linha para cada parte marcada que depende dela. O aviso some quando a parte volta e
  não impede a criação. O card criado guarda o título em `request.split.missing`.

- [ ] **CA7. Criar gera um card por parte marcada**
  Cada card nasce em Rascunhos com o título da parte, o pedido dela, os anexos do original e "Parte X de Y" com link. A
  escrita entra na fila na mesma ordem. As não marcadas ficam `dismissed` no original.

- [ ] **CA8. Clique repetido não repete cards**
  Duas chamadas simultâneas, de duas abas ou duas pessoas, criam um conjunto de cards. A outra recebe
  `409 CARD_SPLIT_ALREADY_DECIDED`, e a tela relê o card.

- [ ] **CA9. Falha na criação não deixa metade**
  Se um slug é ocupado durante a criação, nenhum card fica gravado, o original segue em Rascunhos e a API tenta outro
  slug. Se o GitHub falha na checagem, a resposta é o erro do GitHub e as partes continuam disponíveis.

- [ ] **CA10. Falha na fila não perde o card**
  Se a escrita de um dos cards não entra na fila, o card existe, os outros seguem e o toast diz em quantos a escrita
  não começou. O card parado oferece "Rodar de novo".

- [ ] **CA11. O `depends_on` usa slugs finais**
  Com o slug sugerido ocupado, a parte nasce com `-2`, e quem depende dela recebe `-2` em `request.split.dependsOn`. A
  escrita só fecha com `success` se o frontmatter tiver esses slugs; sem eles, responde `422 AGENT_SPEC_DRAFT_INVALID`
  com `reason: "depends_on_missing"`. Dependência apagada ou descartada deixa de ser cobrada.

- [ ] **CA12. O original vai para Descartados**
  O motivo é "Dividido em N tarefas" ("1 tarefa" no singular), com o login de quem clicou, um link por card criado e
  "Dispensada" nas outras. O card não mostra "spec não encontrada" nem link para o arquivo. Com `discard.via`
  configurado, nenhuma etapa de registro roda.

- [ ] **CA13. Card dividido não reabre**
  "Reabrir" não aparece no card nem no menu do quadro, e `POST .../reopen` responde `409 CARD_SPLIT_NOT_REOPENABLE`. Os
  outros cards de Descartados reabrem como antes.

- [ ] **CA14. Divisão pendente não se aprova**
  A tela não mostra "Aprovar tarefa", e `POST .../spec/approve` responde `409 CARD_SPEC_NOT_READY`, mesmo com um arquivo
  de rodada anterior na branch. "Descartar rascunho" continua funcionando.

- [ ] **CA15. Só quem dispara etapas cria**
  Viewer e quem não tem acesso ao board recebem a recusa do guard. Card de outro board responde `404 CARD_NOT_FOUND`.
  Sem executor ou sem GitHub App, a API recusa antes de mudar qualquer coisa.

- [ ] **CA16. A ordem aparece no quadro**
  Os rascunhos da mesma divisão ficam na ordem das partes em Rascunhos, no quadro e na lista, e o segundo mostra de
  quem depende. A ordem dos outros rascunhos não muda.

- [ ] **CA17. O ciclo avisa**
  Aprovadas as specs, escolher a segunda parte sem a primeira em Novo ciclo mostra o aviso de dependência não entregue.

- [ ] **CA18. O fluxo de uma spec continua igual**
  Um pedido pequeno gera uma spec, sem pergunta de divisão. `complete_stage` sem `split` segue com as mesmas checagens
  e códigos. Cards antigos, sem o campo, abrem, aprovam, descartam e reabrem como antes.

- [ ] **CA19. Kit e documentação**
  O trecho do `/spec` e a regra do modo board descrevem a divisão, `.claude/` está igual ao kit, `KIT_VERSION` é 10 e
  `kitSync.test.ts` passa. `CONTRACT.md` traz o campo, os erros e `request.split`.

- [ ] **CA20. Tema, largura e teclado**
  Painel, resultado e origem ficam legíveis em claro e escuro e não estouram em 390 px com seis partes de texto longo.
  A seleção e a criação funcionam só com teclado, e o foco não se perde depois de criar.

## Etapa 2: blueprint

### 10.1 `packages/kanban-contract`

```ts
// src/requestSplit.ts (novo)
export const SPLIT_PARTS_MIN = 2;
export const SPLIT_PARTS_MAX = 6;
export const SPLIT_REQUEST_MAX = 4000;

export const splitPartSchema = z.object({
    slug: proposalSlugSchema,
    title: z.string().trim().min(1).max(PROPOSAL_TITLE_MAX),
    summary: z.string().trim().min(1).max(PROPOSAL_SUMMARY_MAX),
    request: z.string().trim().min(1).max(SPLIT_REQUEST_MAX),
    dependsOn: z.array(proposalSlugSchema).max(SPLIT_PARTS_MAX - 1).default([]),
});
export type SplitPart = z.infer<typeof splitPartSchema>;
export const splitPartsSchema = z.array(splitPartSchema).min(SPLIT_PARTS_MIN).max(SPLIT_PARTS_MAX);

export const SPLIT_PART_STATUSES = ["pending", "created", "dismissed"] as const;
export type SplitPartStatus = (typeof SPLIT_PART_STATUSES)[number];

export type RequestSplit = {
    /** The writing round that proposed the parts. */
    runId: string;
    parts: (SplitPart & { status: SplitPartStatus; draftSlug: string | null })[];
    decidedAt: string | null;
    decidedBy: { userId: string; login: string } | null;
};

/** Where a draft born from a split came from; `dependsOn` holds the slugs the cards ended up with. */
export type RequestSplitOrigin = {
    cardSlug: string;
    cardTitle: string;
    part: number;
    total: number;
    dependsOn: { slug: string; title: string }[];
    /** Titles of the parts this one depends on that nobody turned into a draft. */
    missing: string[];
};

export type SplitProblem =
    | { reason: "duplicate_slug"; slug: string }
    | { reason: "unknown_dependency" | "dependency_not_before"; slug: string; dependency: string };

/** A dependency must point to an earlier part, which also rules out cycles. */
export function splitProblem(parts: readonly SplitPart[]): SplitProblem | null;

type SplitState = { split?: Pick<RequestSplit, "decidedAt"> | null };
export const hasPendingSplit = (card: SplitState) => card.split != null && card.split.decidedAt === null;
export const isSplitDecided = (card: SplitState) => card.split != null && card.split.decidedAt !== null;

export const createSplitDraftsSchema = z.object({
    runId: z.string().min(1).max(128),
    slugs: z.array(proposalSlugSchema).min(1).max(SPLIT_PARTS_MAX)
        .refine((slugs) => new Set(slugs).size === slugs.length),
});

export type SplitDraftsRefusal =
    | "CARD_SPLIT_ALREADY_DECIDED" | "CARD_NOT_DRAFT" | "CARD_SPLIT_NOT_READY" | "CARD_SPLIT_CHANGED";
/** In this order: decided, not a draft, not ready, another round. */
export function splitDraftsRefusal(card, runId: string): SplitDraftsRefusal | null;

/** Direct dependencies only: each selected part with the unselected ones it needs. */
export function unselectedDependencies(
    parts: readonly Pick<SplitPart, "slug" | "dependsOn">[],
    selected: ReadonlySet<string>
): { slug: string; dependency: string }[];

export const splitDiscardReason = (count: number) =>
    count === 1 ? "Dividido em 1 tarefa" : `Dividido em ${count} tarefas`;
```

`splitDraftsRefusal` usa `draftStatus(card) === "split"` para "pronta". Para não criar import circular,
`hasPendingSplit` e `isSplitDecided` ficam em `specAuthoring.ts` e `requestSplit.ts` importa de lá. `discovery.ts` já
importa `specAuthoring.ts`, e `requestSplit.ts` importa os dois.

```diff
 // agentContract.ts, completeStageInputSchema
     suggestions: ...,
+    /** Only when a writing round ends in success: the parts a person agreed to split the request into. */
+    split: splitPartsSchema.optional(),

 // specAuthoring.ts
-export type SpecDraftStatus = "writing" | "waiting" | "ready" | "failed" | "idle";
+export type SpecDraftStatus = "writing" | "waiting" | "ready" | "split" | "failed" | "idle";
 export type SpecDraftInput = { ...; lastRun: CardLastRun | null;
+    split?: { decidedAt: string | null } | null };
 // draftStatus
-    return lastSpecRunSucceeded(card) ? "ready" : "idle";
+    if (!lastSpecRunSucceeded(card)) return "idle";
+    return hasPendingSplit(card) ? "split" : "ready";
 // canApproveSpec
-        lastSpecRunSucceeded(card)
+        lastSpecRunSucceeded(card) && !hasPendingSplit(card)

 // cardDiscard.ts
 type DiscardableCard = { ...;
+    split?: { decidedAt: string | null } | null };
 export type CardReopenRefusal = "CARD_NOT_DISCARDED"
+    | "CARD_SPLIT_NOT_REOPENABLE"
 // cardReopenRefusal, depois de CARD_NOT_DISCARDED
+    if (isSplitDecided(card)) return "CARD_SPLIT_NOT_REOPENABLE";

 // cardEvent.ts CARD_ACTIONS      + "spec_split"
 // flowMetrics.ts                 + spec_split: "approval"
 // agentResults.ts AgentCardRequest + split: RequestSplitOrigin | null
 // index.ts                       + export * from "./requestSplit"
 // kit.ts                         KIT_VERSION 9 → 10
```

### 10.2 `packages/sdk`

```ts
// types/board/card.ts
export type CardSplitDTO = {
    runId: string;
    /** `request` is `null` once decided: the text lives on the card the part became. */
    parts: {
        slug: string; title: string; summary: string; request: string | null;
        dependsOn: string[]; status: SplitPartStatus; draftSlug: string | null;
    }[];
    decidedAt: string | null;
    decidedBy: { login: string } | null;
};
// CardRequestDTO: + split?: RequestSplitOrigin | null;
// CardDTO:        + split?: CardSplitDTO | null;
export type CreateSplitDraftsRequest = { runId: string; slugs: string[] };
/** `notQueued`: drafts created whose writing did not enter the queue. */
export type SplitDraftsResultDTO = { card: CardDTO; drafts: CardDTO[]; notQueued: number };

// actions/boardCard/action.ts
async createSplitDrafts(boardId: string, slug: string, body: CreateSplitDraftsRequest): Promise<SplitDraftsResultDTO>
// POST `${cardPath(boardId, slug)}/split`
```

### 10.3 `apps/api`

**`mappers/card.mapper.ts`.** `CardRecord` passa a omitir `split` do DTO e a ter `split?: RequestSplit | null`.
`toSplit` lê o documento: sem `runId` ou sem parte válida devolve `null`; parte sem `slug` ou `title` é descartada;
`status` desconhecido vira `pending`. `toRequestSplit` segue `toRequestFollowup` (`:272-284`). `toCardDTO` (`:810-844`)
troca `request` por `null` quando `decidedAt` existe e tira `userId` de `decidedBy`. `splitDocument(runId, parts)`
monta a forma gravada. `PERSISTED_KEYS` (`:107-135`) não muda: as duas escritas são diretas na transação, como as de
`stageResults`.

**`lib/agent-contract/agent-tools.ts`**

```ts
/** Why the parts cannot end this round; the run stays open so the agent can fix the call. */
async function refuseSplit(input: CompleteStageInput, parts: SplitPart[], ctx: AgentContext) {
    const reason = splitPlacementProblem(input, ctx); // "outcome" | "stage" | "cycle" | "unrefined_proposal" | null
    if (reason !== null)
        return { ok: false, code: "AGENT_SPLIT_NOT_ALLOWED", status: HTTP_STATUS.CONFLICT, detail: { reason } };
    const problem = splitProblem(parts);
    if (problem !== null)
        return { ok: false, code: "AGENT_SPLIT_INVALID", status: HTTP_STATUS.UNPROCESSABLE_ENTITY, detail: problem };
    const events = await cardEventRepository.listByCard(ctx.card.id);
    return events.some((event) => event.type === "answer" && event.stageKey === SPEC_STAGE_KEY)
        ? null
        : refuse("AGENT_SPLIT_NOT_CONFIRMED", HTTP_STATUS.CONFLICT);
}
```

```diff
 async function completeStage(event, ctx) {
+    const { split } = event.input;
-    if (event.input.outcome === "success" && ctx.run.stageKey === SPEC_STAGE_KEY && ctx.card.lane === "drafts") {
-        const refusal = await refuseUnapprovableDraft(ctx);
+    const endsWriting = event.input.outcome === "success" && ctx.run.stageKey === SPEC_STAGE_KEY
+        && ctx.card.lane === "drafts";
+    if (split !== undefined || endsWriting) {
+        const refusal = split === undefined
+            ? await refuseUnapprovableDraft(ctx)
+            : await refuseSplit(event.input, split, ctx);
         if (refusal !== null) return refusal;
     }
     ...
     const result = await completeRun({ ...,
         stageResult: event.input.result,
+        split: endsWriting ? (split ?? null) : undefined,
     });
```

Em `refuseUnapprovableDraft`, depois de `checked.ok`:

```ts
const required = await liveSplitDependencies(ctx.card);
const slugs = required.map(({ slug }) => slug).filter((slug) => !checked.spec.dependsOn.includes(slug));
if (slugs.length === 0) return null;
return { ok: false, code: "AGENT_SPEC_DRAFT_INVALID", status: HTTP_STATUS.UNPROCESSABLE_ENTITY,
    detail: { path, ref, reason: "depends_on_missing", slugs } };
```

`liveSplitDependencies(card)` fica em `lib/split-dependencies.ts`: lê cada `request.split.dependsOn` com
`cardRepository.findBySlug(card.boardId, slug)` e mantém os que existem fora de Descartados. Card sem `request.split`
não gera leitura. `buildAgentCardView` (`agent-card-view.ts:243-317`) usa a mesma função e `agentRequestOf` recebe o
resultado.

**`lib/agent-contract/mcp.ts:95`**, acrescentar à descrição de `complete_stage`: "When a person agreed on the card to
split a large request, the spec stage ends with success and split: two to six parts in delivery order, each with a
suggested slug, title, summary, full request and the slugs of the earlier parts it depends on, and no spec file."

**`lib/orchestrator/orchestrator.ts` e `repositories/run.repository.ts`.** `completeRun` e `finishOnCard` ganham
`split?: SplitPart[] | null`. Ausente não mexe no campo; `null` limpa; lista grava.

```diff
 // applyCompletion, no transaction.update do card
             ...stageResultPatch(run.stageKey, input.stageResult, now),
+            ...(input.split === undefined
+                ? {}
+                : { split: input.split === null ? null : splitDocument(run.id, input.split) }),
```

**`lib/spec-draft.ts`.** `newDraftDocument` ganha `split?: RequestSplitOrigin` e `order?: number`; grava
`request.split: input.split ?? null` e `order: input.order ?? 0`. `createSpecDraft` não muda.

**`repositories/card.repository.ts`**

```diff
 // approveDraft, dentro da transação
-                data.state !== "idle"
+                data.state !== "idle" ||
+                hasPendingSplit(this.toDTO(snapshot.id, data))
```

```ts
/**
 * Creates every chosen part and takes the split draft to Discarded in one transaction, so
 * either all the cards exist or none does. `SLUG_TAKEN` asks the caller for other slugs.
 */
async splitDraft(id: string, input: {
    runId: string;
    drafts: { id: string; partSlug: string; slug: string; document: Record<string, unknown> }[];
    by: RunPerson;
    now: Date;
}): Promise<{ ok: true } | { ok: false; code: "CARD_NOT_FOUND" | "SLUG_TAKEN" | SplitDraftsRefusal }> {
    // 1. transaction.get(original) e transaction.getAll(...refs dos cards novos)
    // 2. original ausente ou apagado → CARD_NOT_FOUND; splitDraftsRefusal(current, runId) → recusa
    // 3. algum card novo já existe → SLUG_TAKEN
    // 4. transaction.create de cada documento
    // 5. transaction.update(original): lane "discarded", stageKey null, state "idle", cycleId null, pendingAsk null,
    //    doneBySync false, discard: discardDocument({ reason: splitDiscardReason(n), stageKey: null, by: pessoa,
    //    at, pending: false, recorded: null }), split com parts created/dismissed, decidedAt, decidedBy,
    //    movedAt, movedByUserId, updatedAt
    // 6. bumpBoardInTransaction uma vez
}
```

**`lib/split-drafts.ts`** (novo)

```ts
const CREATE_ATTEMPTS = 3;

export async function createSplitDrafts(input: {
    board: Board; card: CardRecord; runId: string; slugs: string[]; by: RunPerson; github: GithubClient; now?: Date;
}): Promise<DraftRefusal | { ok: true; card: CardRecord; drafts: CardRecord[]; notQueued: number }> {
    // refusal cedo; chosen = parts na ordem da divisão, filtradas por slugs; tamanho diferente → CARD_SPLIT_CHANGED
    for (let attempt = 0; attempt < CREATE_ATTEMPTS; attempt += 1) {
        // finalSlugs: Map<slug sugerido, slug final>, um a um, com o conjunto já usado no lote
        // documents: newDraftDocument({ text: `${title}\n\n${request}`, title, attachments: card.request.attachments,
        //   split: { cardSlug, cardTitle, part: i + 1, total, dependsOn, missing }, order: i, by, now })
        // splitDraft(...): SLUG_TAKEN → continue; outra recusa → devolve; ok → sai do laço
    }
    // esgotou → SPEC_DRAFT_SLUG_UNAVAILABLE
    // triggerStage de cada um na ordem, em try/catch com logEvent só do nome do erro; soma notQueued
    // relê o original e os cards
}
```

**`split/route.ts`** segue `suggestions/draft/route.ts` com `parseCreateSplitDrafts` (em
`validation/card-split.schema.ts`), `createSplitDrafts`, `recordCardAction(ctx, result.card, "spec_split")` e
`toCardDTO`.

```json
// POST /boards/b1/cards/convites-e-papeis/split
{ "runId": "r7", "slugs": ["invite-link", "board-roles"] }

// 201
{ "data": {
    "card": { "slug": "convites-e-papeis", "lane": "discarded",
      "discard": { "reason": "Dividido em 2 tarefas", "pending": false, "...": "..." },
      "split": { "runId": "r7", "decidedAt": "2026-12-24T15:00:00.000Z", "decidedBy": { "login": "octocat" },
        "parts": [
          { "slug": "invite-link", "status": "created", "draftSlug": "invite-link-2", "request": null, "...": "..." },
          { "slug": "board-roles", "status": "created", "draftSlug": "board-roles", "request": null, "...": "..." },
          { "slug": "audit-screen", "status": "dismissed", "draftSlug": null, "request": null, "...": "..." }] } },
    "drafts": [
      { "slug": "invite-link-2", "lane": "drafts", "order": 0, "...": "..." },
      { "slug": "board-roles", "lane": "drafts", "order": 1,
        "request": { "split": { "cardSlug": "convites-e-papeis", "cardTitle": "Convites e papéis", "part": 2, "total": 2,
          "dependsOn": [{ "slug": "invite-link-2", "title": "Convite por link" }], "missing": [] }, "...": "..." },
        "...": "..." }],
    "notQueued": 0 } }

// 409
{ "error": { "code": "CARD_SPLIT_ALREADY_DECIDED" } }
```

### 10.4 `apps/app`

```
BOARDS/(components)/
  SplitPartsPanel.tsx      novo: seleção, aviso, contagem e botão
  SplitResultList.tsx      novo: destino de cada parte no card original
  SplitOrigin.tsx          novo: "Parte X de Y de …" e dependências, com links
  SpecDraftDetail.tsx      task = status === "split" ? SplitPartsPanel : DraftSpecPanel; SplitOrigin no topo
  RequestPanel.tsx         SplitOrigin acima do pedido
  DraftCardControls.tsx    "Ver partes"; linha de origem da parte
  draftCardStatus.ts       split: "warning"; draftOriginLine recebe o request
  turnActor.ts             split: "person"
  groupCardsByColumn.ts    newestFirst desempata por order
BOARDS/(hooks)/useSpecDraftCrud.tsx                    createSplitDraftsMutation
BOARDS/(pages)/[id]/cards/[slug]/CardDetailClient.tsx  SplitResultList no lugar de SpecSection; esconde a linha da spec
```

```tsx
// SplitPartsPanel.tsx; o pai passa key={card.split.runId}, para uma rodada nova recomeçar com tudo marcado
type SplitPartsPanelProps = {
    split: CardSplitDTO;
    canCreate: boolean;
    isCreating: boolean;
    boardsDictionary: BoardsDictionary;
    onCreate: (slugs: string[]) => void;
};
const [skipped, setSkipped] = useState<ReadonlySet<string>>(new Set());
const selected = split.parts.filter((part) => !skipped.has(part.slug));
const warnings = unselectedDependencies(split.parts, new Set(selected.map((part) => part.slug)));
```

```diff
 // groupCardsByColumn.ts
 const newestFirst = (left, right) =>
     right.createdAt.localeCompare(left.createdAt) ||
+    left.order - right.order ||
     left.slug.localeCompare(right.slug);
```

`createSplitDraftsMutation` recebe `{ card, runId, slugs }`. No sucesso: `setQueryData` do original, toast conforme
`notQueued` e `drafts.length`, `refreshCard(card.slug)`. No erro: toast e invalidação de
`queryKeys.boards.card(boardId, card.slug)` e da lista.

### 10.5 Kit, `.claude` e documentação

Mesmo texto em `kit/commands/spec.md` e `.claude/commands/spec.md`, e em `kit/.claude/rules/board-mode.md` e
`.claude/rules/board-mode.md`.

`/spec`, no item "Toda rodada termina com commit" (`kit/commands/spec.md:18`), acrescentar: "A rodada que pergunta sobre
a divisão e a que devolve as partes não gravam spec, não commitam e não chamam `attach_artifact`."

`/spec`, seção nova depois de "Rascunho vindo de uma proposta" (`:58`):

```markdown
### Dividir um pedido grande

- Divida só quando o pedido junta dois ou mais assuntos que dariam PRs separadas, cada uma útil sozinha. Camadas da
  mesma feature (API, tela, testes) e passos de um fluxo só não são motivo. Na dúvida, escreva uma spec.
- Pergunte antes, numa chamada `ask` só com essa pergunta: a primeira opção é dividir, marcada como recomendada, com
  as partes na descrição; a segunda é seguir com uma spec. Encerre com `needs_input`. As outras perguntas ficam para a
  escrita de cada parte.
- Com o "sim", encerre com `complete_stage`, `outcome: success` e `split`: de 2 a 6 partes na ordem de entrega. Cada
  uma tem `slug` (inglês, kebab-case), `title`, `summary`, `request` e `dependsOn` com os `slug` de partes anteriores.
  O `request` precisa se bastar: quem escrever a spec não lê o pedido original.
- Com o "não", ou outra resposta, escreva uma spec e não pergunte de novo.
- Não proponha divisão com `--cycle` nem com `request.proposal.refine: false`: ali ninguém responde.
- Se o `get_card` trouxer `request.split`, o pedido é uma parte de uma divisão. Copie todos os slugs de
  `request.split.dependsOn` para o `depends_on` da spec; o board recusa o `success` sem eles. A spec dessas partes
  pode não estar na base ainda. Cite em "Riscos" cada título de `request.split.missing`.
```

`board-mode.md`: em §3, no item "Toda etapa termina com commit" (`:87`), a exceção da rodada do `/spec` que trata da
divisão; em §4, depois de `suggestions` (`:127-133`), um item dizendo que `split` só vale na etapa `spec` e remete ao
trecho do `/spec`.

Depois: `KIT_VERSION` 10, `kit/.kanban/kit-version` com `10`, `node kit/apply.mjs . --update --yes` e o digest em
`MANAGED_DIGESTS[10]`. Os testes que leem `.claude/` e `kit/` são os de `kitSync.test.ts`.

| Documento | Mudança |
|---|---|
| `docs/board/CONTRACT.md` | `split?` na linha do `complete_stage` (`:84`); parágrafo depois de `:99` com onde vale e a ausência de arquivo; `depends_on_missing` na lista de motivos (`:95-97`); `request.split` no `get_card` (`:119`); três códigos na tabela de erros (`:126-153`) |
| `docs/board/ARCHITECTURE.md` | Descartados recebe o rascunho dividido sem passar por `discard.via` e sem reabrir (`:59`); Rascunhos tem terceira saída (`:61-65`); `split` e `request.split` na coleção `card` (`:132`) |
| `docs/board/DECISIONS.md` | ideia do Cline Kanban (`:104-105`): além da sugestão, a escrita pode propor a divisão |
| `docs/board/SCREENS.md` | painel de partes nas linhas do Quadro e do Card (`:28`, `:30`) |
| `kit/README.md` | parágrafo em "Escrita de specs no board" (`:80-86`): a divisão exige o kit 10 |

`ACCESS.md` e `IMPORT.md` não mudam: não há permissão nova do GitHub App nem opção no `board.yml`.

### 10.6 Ordem de publicação e compatibilidade

1. **API antes do kit.** Com kit novo e API antiga, o `z.object` descarta `split` e a API responde
   `AGENT_SPEC_DRAFT_MISSING`: a rodada falha.
2. **App junto com a API ou logo depois.** Com API nova e app antigo, um rascunho dividido aparece como "Tarefa
   pronta", e aprovar responde `CARD_SPEC_NOT_READY`. Não perde dado.
3. **Kit por último**, em cada repositório importado, pelo aviso de versão que o board já mostra.

| Combinação | Resultado |
|---|---|
| Kit 9 com API nova | uma spec por pedido, como hoje |
| Runner antigo com API nova | funciona; o schema vem do `tools/list` da API |
| Kit 9 escrevendo a spec de uma parte | o agente não conhece `request.split`; a API recusa sem `depends_on`, e o `detail` diz quais slugs faltam |
| Voltar a versão da API | o campo `split` fica no documento e é ignorado; o original continua em Descartados e volta a oferecer "Reabrir" |

Neste repositório, kit, API e app sobem na mesma PR. A API e o app publicam pelo deploy, e o runner lê o `.claude/`
da branch de cada card, então cards abertos antes do merge seguem com o kit 9 até receber a base.

### 10.7 Ordem de implementação e commits

1. `feat(kanban-contract): request split parts, draft status and reopen rule`
2. `feat(sdk): split fields on the card and create split drafts action`
3. `feat(api): end a writing round with split parts`
4. `feat(api): require the split dependencies in the draft header`
5. `feat(api): create linked drafts from a split`
6. `feat(app): choose the parts of a split request`
7. `feat(app): show where split drafts came from and their order`
8. `feat(internationalization): split copy and error codes`
9. `feat(kanban-contract): board-mode instructions for splitting a request` (kit, `.claude/`, versão e digest juntos,
   porque o teste de sincronia exige)
10. `docs(board): request split in the agent contract`
11. `docs(features): request-split-into-specs`

Os `Record` exaustivos do app param de compilar no passo 1, e a tipagem do dicionário no passo 6. Escreva as chaves de
i18n antes da tela e separe os commits no fim.

Comentário de código segue [`code-comments.md`](../../../../.claude/rules/code-comments.md): nenhum cita este plano, os
critérios ou o card.

**Env ou config nova:** nenhuma. **Pendência de infraestrutura:** nenhuma.

## 11. Riscos

- **Divisão demais.** Seguram: o critério no kit, a pergunta, a seleção e o teto de seis. A qualidade desse
  julgamento só se mede com uso.
- **`success` recusado por falta de `depends_on`.** O `detail` diz o que falta. Se a pessoa quiser soltar uma
  dependência, precisa editar o frontmatter depois da escrita, na branch, antes de aprovar.
- **Uma parte dividida de novo.** O card dela vai para Descartados e deixa de ser cobrado das irmãs. A ligação com as
  partes novas não é refeita.
- **Seis disparos em sequência na mesma requisição.** Cada `triggerStage` lê e escreve no Firestore e chama
  `pumpBoard` (`orchestrator.ts:102-159`). A duração não foi medida; o `/test` cronometra com seis partes.
- **Tela antiga aberta durante uma rodada nova.** O `runId` recusa com `CARD_SPLIT_CHANGED`.
- **Contenção.** A spec declara `contends_on` em `agentContract.ts`, `spec-draft.ts` e `SpecDraftDetail.tsx`. Outra
  tarefa que suba `KIT_VERSION` conflita no número e no digest.

## 12. Perguntas em aberto

Nenhuma. As ambiguidades foram resolvidas pela ordem política, spec, padrão do repositório e menor impacto.

## 13. Decisões tomadas sem você

| # | Decisão | Alternativa descartada | Regra | Tipo |
|---|---|---|---|---|
| D1 | As partes vão num campo `split` do `complete_stage` | ferramenta própria, como `propose_spec`: deixaria partes gravadas sem a etapa fechar | `repo_pattern` | técnica |
| D2 | As partes se referem pelo slug sugerido, e cada dependência aponta para uma parte anterior | índice numérico; detecção de ciclo em separado | `repo_pattern` | técnica |
| D3 | Pedido de cada parte com até 4.000 caracteres | 10.000, como o pedido digitado: seis partes não caberiam nos 100 KiB do corpo | `least_impact` | técnica |
| D4 | A API exige uma pergunta respondida na etapa, sem ler o conteúdo da resposta | marcar a pergunta como "de divisão" no contrato do `ask` | `least_impact` | técnica |
| D5 | A proposta fica no card, não no evento do relatório | estado por item no evento, como nas sugestões | `least_impact` | técnica |
| D6 | Todos os cards nascem e o original sai numa transação só | reservar, criar um a um e devolver o que falhou, como descreve o risco da spec | `least_impact` | técnica |
| D7 | Rascunho com divisão pendente não se aprova, mesmo com arquivo de rodada anterior na branch | deixar aprovar o arquivo antigo | `spec` | produto |
| D8 | "Descartar rascunho" continua valendo com a divisão pendente e recusa todas as partes | botão "Dispensar todas", que levaria a Descartados | `least_impact` | produto |
| D9 | Todas as partes começam marcadas, e o botão mostra a quantidade, sem diálogo de confirmação | começar desmarcadas ou pedir confirmação | `least_impact` | produto |
| D10 | A API recusa a escrita de uma parte sem os slugs em `depends_on` | só instruir o agente no kit; ou somar os slugs na aprovação, deixando o arquivo diferente do card | `spec` | técnica |
| D11 | Dependência não marcada fica fora de `depends_on` e aparece como aviso no rascunho e na spec | gravar o slug sugerido, que não existe | `spec` | produto |
| D12 | O original vai direto a Descartados, sem rodar `discard.via` | registrar o descarte numa PR | `least_impact` | produto |
| D13 | Card dividido não reabre nem pela API (`CARD_SPLIT_NOT_REOPENABLE`) | esconder só o botão | `repo_pattern` | técnica |
| D14 | Os anexos do original vão para todas as partes | não copiar, ou deixar o agente escolher | `least_impact` | produto |
| D15 | Com a divisão pronta não há "Rodar de novo", igual ao rascunho com spec pronta | botão para pedir outra divisão ou uma spec só | `repo_pattern` | produto |
| D16 | Uma ação só na linha do tempo, "dividiu o pedido em tarefas", contada como aprovação nas métricas | evento `discarded` a mais, ou uma ação por card | `repo_pattern` | técnica |
| D17 | Rascunhos da mesma divisão ordenam por `order` no empate de data | datas de criação artificiais, com milissegundos de diferença | `least_impact` | técnica |
| D18 | Nomes na tela: "Divisão proposta", "Ver partes", "Criar N rascunhos", "Dispensada" | "Quebra", "Subtarefas", "Épico" | `repo_pattern` | produto |
| D19 | `KIT_VERSION` 10, com o critério de divisão no trecho do `/spec` | só a regra geral, sem critério | `spec` | técnica |
