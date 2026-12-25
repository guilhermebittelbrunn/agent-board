# Plano: o agente sugere tarefas de acompanhamento ao fim da etapa

- **Spec:** [`specs/features/followup-suggestions.md`](../../../../specs/features/followup-suggestions.md) (aprovada no board)
- **Branch:** `feat/followup-suggestions`
- **Modo:** board, dentro de um ciclo. Sem perguntas: as decisões estão na seção 13, cada uma com a regra usada.

## Etapa 1: análise

### 1. Contexto

A revisão e o teste encontram trabalho fora do escopo (um bug em outra tela, um teste que falta). Hoje isso vai
para a seção Pendências do `summary`, em texto livre, e só vira card quando alguém recolhe à mão. O
`infraPending` já resolveu o mesmo problema para infraestrutura: lista estruturada no `complete_stage`, guardada
no evento `report`, com estado marcado por uma pessoa. Esta feature faz o mesmo para tarefas de
acompanhamento, e o estado final de uma sugestão é um rascunho na coluna Rascunhos.

**Objetivo:** o agente manda até cinco sugestões no `complete_stage`; o relatório da etapa mostra cada uma com
"Criar rascunho" e "Dispensar"; criar usa o fluxo de rascunho que já existe, com o texto da sugestão como
pedido; o rascunho novo mostra o card de origem; a escolha entra na linha do tempo do card de origem.

**Corte de MVP (da spec, sem mudança):**

1. `complete_stage` aceita até cinco sugestões, cada uma com título e texto curto; os limites ficam no
   `@repo/kanban-contract`.
2. O relatório da etapa mostra as sugestões com "Criar rascunho" e "Dispensar"; a escolha fica na linha do tempo.
3. "Criar rascunho" usa o fluxo de rascunho existente e o rascunho mostra o card de origem.
4. Só quem tem `trigger` cria ou dispensa, e a API confere.
5. Os comandos `/review` e `/test` do kit dizem quando usar sugestões em vez de Pendências.

Mais o que a spec fechou nas perguntas: sugestões entram como campo do `complete_stage` (não numa ferramenta
própria) e `create_card` sai do contrato.

**Fora de escopo (da spec):** criar card sem clique; dependência entre o card novo e o de origem; quebra de
épico pelo `/analyze`. Também fica fora: lista de sugestões na tela do ciclo, desfazer um "Dispensar", editar o
texto da sugestão antes de criar o rascunho, e mostrar as sugestões ao agente no `get_card`.

**Apps impactados:** `packages/kanban-contract`, `packages/sdk`, `apps/api`, `apps/app`,
`packages/internationalization`, `kit/` e `.claude/` (regra e trechos de comando), `docs/board/CONTRACT.md`.

### 1.1 Conferência da spec contra o código

| Afirmação da spec | No código | Situação |
|---|---|---|
| `agent-tools.ts:264-268`: ferramenta fora da lista responde `AGENT_TOOL_NOT_AVAILABLE`, inclusive `create_card` | `default` do `runTool` em `apps/api/(shared)/lib/agent-contract/agent-tools.ts:264-268` | Correto |
| `CONTRACT.md:88`: `create_card` responde 501 | `docs/board/CONTRACT.md:88` | Correto |
| `drafts/route.ts:25-28`: `createSpecDraft` com guard `trigger` | `apps/api/app/(routes)/boards/[id]/drafts/route.ts:27` (`requireBoardApi("trigger", …)`) e `createSpecDraft` em `apps/api/(shared)/lib/spec-draft.ts:254-297` | Correto, linhas deslocadas |
| `CONTRACT.md:84`: `complete_stage` aceita `decisions` e `infraPending` com limites | `docs/board/CONTRACT.md:84`; schema em `packages/kanban-contract/src/agentContract.ts:110-127` | Correto |
| `DECISIONS.md:104-105` registra a ideia de o agente quebrar trabalho em cards | `docs/board/DECISIONS.md:104-105` | Correto |

Outros fatos que o plano usa:

- **Molde do estado por item de relatório:** `infraPendingDone` no evento `report`, mapa por posição
  (`apps/api/(shared)/mappers/card-event.mapper.ts:79-81`, `:153-155`, `:252-275`, `:386-388`), gravado numa
  transação em `cardEventRepository.setInfraPendingDone`
  (`apps/api/(shared)/repositories/card-event.repository.ts:553-618`), exposto pela rota
  `apps/api/app/(routes)/boards/[id]/cards/[slug]/infra-pending/route.ts` com `requireBoardApi("trigger")`.
- **Molde de "um clique cria um rascunho sem duplicar":** `acceptProposal`
  (`apps/api/(shared)/lib/discovery/discovery-accept.ts:39-127`) marca a proposta como decidida antes de criar o
  rascunho, devolve a proposta a `pending` se a criação falha e liga o `cardSlug` depois. A rota
  (`.../discoveries/[discoveryId]/proposals/[proposalId]/accept/route.ts`) confere executor e GitHub App antes de
  mudar qualquer coisa.
- **Origem guardada no rascunho:** `newDraftDocument` grava `request.proposal`
  (`apps/api/(shared)/lib/spec-draft.ts:200-252`), lido por `toRequestProposal`
  (`apps/api/(shared)/mappers/card.mapper.ts:262-270`) e exposto em `CardRequestDTO.proposal`
  (`packages/sdk/src/types/board/card.ts:49-60`). O agente vê o mesmo campo em `agentRequestOf`
  (`apps/api/(shared)/lib/agent-contract/agent-card-view.ts:94-112`; tipo em
  `packages/kanban-contract/src/agentResults.ts:34-47`).
- **Linha do tempo:** `recordCardAction` (`apps/api/(shared)/lib/activity-log.ts:28-61`) grava um evento
  `action`; as ações estão em `CARD_ACTIONS` (`packages/kanban-contract/src/cardEvent.ts:23-34`) e cada uma
  precisa de grupo em `CARD_ACTION_GROUP` (`packages/kanban-contract/src/flowMetrics.ts:36-50`), senão não compila.
- **Relatório no app:** `CardEventItem.tsx:323-342` renderiza o `report` e, abaixo, a lista de `infraPending`
  só leitura. As ações do item chegam por `CardEventActions` (`CardEventItem.tsx:33-37`), montadas em
  `CardActivityPanel.tsx:87-103`.
- **MCP:** `mcpToolList` deriva o `inputSchema` do contrato (`apps/api/(shared)/lib/agent-contract/mcp.ts:145-151`),
  então o campo novo aparece no `tools/list` sem código. A descrição do `complete_stage` está em `mcp.ts:95-96`.
  O runner (`apps/runner/src`) não define schema de `complete_stage`; só chama a ferramenta
  (`run-job.ts:373`, `:853`). Nada muda lá.
- **`create_card`:** existe em `createCardInputSchema` e `AGENT_CONTRACT_TOOLS`
  (`agentContract.ts:133-138`, `:162-172`), fica fora de `AGENT_MCP_TOOLS` (`:202-212`), tem um ramo em
  `checkToolScope` (`apps/api/(shared)/lib/agent-contract/agent-scope.ts:12-14`) e testes em
  `apps/api/__tests__/agentToolScope.test.ts:43-50` e `agentToolsRoutes.test.ts:834-856`.
- **Kit:** `KIT_VERSION = 8` (`packages/kanban-contract/src/kit.ts:1`), `kit/.kanban/kit-version` = `8`, digests em
  `packages/kanban-contract/__tests__/kitSync.test.ts:18-27`. A regra `.claude/rules/board-mode.md` é igual à do kit
  (`diff` sem saída). O item de `infraPending` está em `kit/.claude/rules/board-mode.md:122-126`.

Referências não lidas: a URL do Cline Kanban citada na spec. Não muda o desenho; a spec já tirou dela o que
importava.

### 2. Dados (Firestore)

Coleção `cardEvent`. Sem coleção nova, índice novo ou consulta nova.

**Campos novos no documento de evento** (`CardEventDocument`, todos presentes em todo documento, `null` onde o
tipo não usa, como a regra do próprio tipo pede em `card-event.mapper.ts:59-62`):

| Campo | Tipo | Default | Usado em | Por quê |
|---|---|---|---|---|
| `suggestions` | `{ title: string; body: string }[] \| null` | `null`; `[]` num `report` sem sugestões | `report` | O que o agente sugeriu, na ordem que mandou |
| `suggestionStates` | `Record<string, SuggestionStateDocument> \| null` | `null` | `report` | Escolha da pessoa por posição, no molde de `infraPendingDone` |
| `suggestion` | `{ title: string; draftSlug: string \| null } \| null` | `null` | `action` | Qual sugestão a ação na linha do tempo cita, sem procurar o relatório |

`SuggestionStateDocument = { status: "drafted" | "dismissed"; by: RunPerson; at: Date; draftSlug: string | null }`.

- Ausência da chave = sugestão pendente.
- `drafted` com `draftSlug: null` é o intervalo entre reservar a sugestão e o rascunho existir (seção 4.3). Se o
  rascunho falha, a chave sai do mapa.
- Documentos antigos não têm os campos: o mapper lê ausência como `[]` e `{}`. Sem migração.

**Campo novo no card (rascunho criado pela sugestão):** `request.followup`

| Campo | Tipo | Default | Por quê |
|---|---|---|---|
| `request.followup` | `{ cardSlug: string; cardTitle: string; eventId: string } \| null` | `null` em todo rascunho que não veio de sugestão | O rascunho mostra o card de origem e linka para o relatório (`eventId` vira âncora) |

O título é copiado na criação para a origem continuar legível se o card de origem for descartado.

**Ações novas** em `CARD_ACTIONS`: `suggestion_drafted` e `suggestion_dismissed`, gravadas no card de origem.
Herdam o `expiresAt` de 180 dias das ações de pessoa; o estado fica no `report`, que não expira.

### 3. Contrato

**`@repo/kanban-contract`**

- `agentContract.ts`:
  - `MAX_STAGE_SUGGESTIONS = 5`, `MAX_SUGGESTION_TITLE = 140`, `MAX_SUGGESTION_BODY = 1000` (exportados).
  - `stageSuggestionSchema = z.object({ title: trim 1..140, body: trim 1..1000 })` e o tipo `StageSuggestion`.
  - `completeStageInputSchema.suggestions = z.array(stageSuggestionSchema).max(5).optional()`.
  - Sai `createCardInputSchema`, a entrada `create_card` de `AGENT_CONTRACT_TOOLS` e o comentário de
    `AGENT_MCP_TOOLS` sobre ela. `MAX_TITLE` (só usado por `create_card`) vira `MAX_SUGGESTION_TITLE`.
- `cardEvent.ts`:
  - `CARD_ACTIONS` ganha `"suggestion_drafted"` e `"suggestion_dismissed"`.
  - `SUGGESTION_STATUSES = ["drafted", "dismissed"] as const` e `SuggestionStatus`.
  - `suggestionTargetSchema = z.object({ eventId: string 1..128, index: int 0..MAX_STAGE_SUGGESTIONS-1 })` e
    `SuggestionTargetInput`, no molde de `markInfraPendingInputSchema` (`cardEvent.ts:91-100`).
- `flowMetrics.ts`: as duas ações em `CARD_ACTION_GROUP` com `null`.
- `agentResults.ts`: `AgentCardRequest` ganha `followup: { cardSlug: string; cardTitle: string } | null`.
- `kit.ts`: `KIT_VERSION` 8 → 9.

**`@repo/sdk`**

- `types/board/cardEvent.ts`:
  - `SuggestionStateDTO = { status: SuggestionStatus; byLogin: string; at: string; draftSlug: string | null }`;
  - variante `report`: `suggestions: StageSuggestion[]` e `suggestionStates: Record<number, SuggestionStateDTO>`;
  - variante `action`: `suggestion: { title: string; draftSlug: string | null } | null`;
  - `SuggestionTargetRequest = SuggestionTargetInput`;
  - `DraftSuggestionResultDTO = { event: CardEventViewDTO; card: CardDTO; run: RunDTO | null }`.
- `types/board/card.ts`: `CardRequestDTO.followup: { cardSlug: string; cardTitle: string; eventId: string } | null`.
- `actions/boardCard/action.ts`: `draftSuggestion(boardId, slug, body)` →
  `POST ${cardPath}/suggestions/draft` (201, `DraftSuggestionResultDTO`) e `dismissSuggestion(boardId, slug, body)`
  → `POST ${cardPath}/suggestions/dismiss` (`CardEventViewDTO`), no molde de `markInfraPending`
  (`action.ts:272-284`).

Quem quebra na compilação: fixtures de `report`, `action` e `request` nos testes (`cardEventMapper.test.ts`,
`cardEventItem*.test.tsx`, `cycleDetail.test.ts`, `specDraft.test.ts`, `cardMapper.test.ts`, `agentToolsRoutes.test.ts`), `CARD_ACTION_GROUP`,
o `timelineCopy.actions[event.action]` do `CardEventItem.headline`, `checkToolScope` (o literal `"create_card"`
deixa de existir no tipo `AgentContractTool`).

### 4. API

#### 4.1 Gravar as sugestões

`agentEventFromTool` (`apps/api/(shared)/lib/card-events.ts:110-120`) grava
`suggestions: event.input.suggestions ?? []` no `report`, ao lado de `infraPending`. `CardEventWrite` aceita o
campo. Descoberta, auditoria e preparo de repositório não gravam evento de card e ignoram o campo, como já
ignoram `result`.

#### 4.2 Rotas e guard

| Método e caminho | Guard | Arquivo |
|---|---|---|
| `POST /boards/[id]/cards/[slug]/suggestions/draft` | `requireBoardApi("trigger")` | `apps/api/app/(routes)/boards/[id]/cards/[slug]/suggestions/draft/route.ts` |
| `POST /boards/[id]/cards/[slug]/suggestions/dismiss` | `requireBoardApi("trigger")` | `apps/api/app/(routes)/boards/[id]/cards/[slug]/suggestions/dismiss/route.ts` |

O guard resolve o papel efetivo (regra 13). Escopo: card pelo slug no board (`cardRepository.findBySlug`); o
evento tem de ser `report` deste card e o índice tem de existir em `suggestions`.

Validação: `parseSuggestionTarget(body)` em `apps/api/(shared)/validation/card-event.schema.ts`, com o schema do
contrato e `VALIDATION_FAILED` 400, no molde de `parseMarkInfraPending`.

#### 4.3 Criar rascunho (`draft`)

Ordem, copiada de `acceptProposal` e da rota de rascunho:

1. Body e schema.
2. `chooseExecutorFor(ctx.profile.id, now, ctx.board.config.specAuthoring, { boardId, stageKey: SPEC_STAGE_KEY })`
   como em `drafts/route.ts:37-50`; sem executor, `RUN_NO_CREDENTIAL_FOR_STAGE` 409 ou `RUN_EXECUTOR_UNAVAILABLE` 503.
3. `getGithubClient()`; sem App, `githubAppNotConfiguredResponse()`.
4. Card de origem pelo slug; sem ele, `CARD_NOT_FOUND` 404.
5. `draftFromSuggestion` (lib nova `apps/api/(shared)/lib/suggestion-draft.ts`):
   1. **Reserva:** `cardEventRepository.updateSuggestionState` numa transação: evento inexistente, apagado, que não é
      `report`, de outro card ou índice fora → `CARD_SUGGESTION_NOT_FOUND`; chave já presente →
      `CARD_SUGGESTION_ALREADY_DECIDED`; senão grava `{ status: "drafted", by, at, draftSlug: null }`, `updatedAt`
      no evento e no card e `bumpBoardInTransaction`. É essa reserva que impede dois rascunhos num duplo clique.
   2. **Rascunho:** `createSpecDraft({ board, text: "<title>\n\n<body>", title, attachments: [], by, github,
      followup: { cardSlug, cardTitle, eventId }, now })`. Erro lançado ou `!ok`: devolve a reserva (remove a
      chave) e repassa o erro.
   3. **Ligação:** grava `draftSlug` no estado da sugestão (falha aqui não desfaz o rascunho; o evento mostra
      "rascunho criado" sem link, como a proposta sem `cardSlug`).
   4. `triggerStage({ board, slug, stageKey: SPEC_STAGE_KEY, by, trigger: "drag" })`; o rascunho existe mesmo se a
      fila recusar, e a resposta traz `run: null`.
6. `recordCardAction(ctx, sourceCard, "suggestion_drafted", { suggestion: { title, draftSlug } })`.
7. 201 `{ data: { event, card, run } }`. Erro do GitHub passa por `githubErrorResponse`, como em
   `drafts/route.ts:66-77`.

`createSpecDraft` e `newDraftDocument` ganham o parâmetro opcional `followup` e gravam
`request.followup: input.followup ?? null`. O slug sai de `slugFromRequest(text)`, que começa pelo título.

#### 4.4 Dispensar (`dismiss`)

`updateSuggestionState` com o plano: sem chave → grava `{ status: "dismissed", by, at, draftSlug: null }`; já
`dismissed` → 200 sem escrever e sem ação nova; `drafted` → `CARD_SUGGESTION_ALREADY_DECIDED` 409. Com mudança,
`recordCardAction(ctx, card, "suggestion_dismissed", { suggestion: { title, draftSlug: null } })`. Resposta 200
`{ data: CardEventViewDTO }`.

#### 4.5 Repositório e mapper

- `cardEventRepository.updateSuggestionState({ boardId, cardId, eventId, index, at, plan })`, onde
  `plan(current: SuggestionStateDocument | null, suggestion: StageSuggestion)` devolve
  `{ ok: true; next: SuggestionStateDocument | null } | { ok: true; unchanged: true } | { ok: false; code }`.
  Uma função cobre reserva, devolução, ligação e dispensa, como `discoveryRepository.updateProposal`. Passa o id
  por `isUsableDocumentId`. Devolve `{ ok: true; changed: boolean; event: CardEventDTO; suggestion }` ou a recusa.
- Mapper: `suggestions`, `suggestionStates` e `suggestion` em `CardEventDocument`, `null` em `cardEventDocument`;
  `asSuggestions` lê pelo `stageSuggestionSchema` (descarta item inválido, corta em 5), `asSuggestionStates` no
  molde de `asInfraPendingDone` (chave fora de 0..4, status desconhecido ou sem `by`/`at` é descartado);
  `asActionSuggestion` no `action`.
- `card.mapper.ts`: `toRequestFollowup`, no molde de `toRequestProposal` (`:262-270`); sem `cardSlug` ou
  `eventId`, `null`.
- `activity-log.ts`: `detail.suggestion?: { title: string; draftSlug: string | null }` gravado no campo
  `suggestion` do evento.
- `agent-card-view.ts`: `agentRequestOf` passa `followup` como `{ cardSlug, cardTitle }`, para quem escreve a spec
  saber de onde ela veio. O texto continua sendo dado (regra 16).

#### 4.6 Erros

| `error.code` | Status | Quando | `apiErrors` |
|---|---|---|---|
| `VALIDATION_FAILED` | 400 | body inválido | já existe |
| `CARD_NOT_FOUND` | 404 | slug não existe no board | já existe |
| `CARD_SUGGESTION_NOT_FOUND` | 404 | evento não é `report` do card, está apagado ou índice fora | **novo** |
| `CARD_SUGGESTION_ALREADY_DECIDED` | 409 | sugestão já virou rascunho, ou já foi dispensada e pediram rascunho | **novo** |
| `RUN_NO_CREDENTIAL_FOR_STAGE` | 409 | ninguém executa a escrita de spec | já existe |
| `RUN_EXECUTOR_UNAVAILABLE` | 503 | executor indisponível | já existe |
| `SPEC_DRAFT_SLUG_UNAVAILABLE` | 409 | os nove slugs candidatos estão ocupados | já existe |
| erros de GitHub (`githubErrorResponse`, App não configurado) | 502/503 | como na rota de rascunho | já existem |
| (guard) | 401/403 | sem sessão ou papel abaixo de `trigger` | já existem |

#### 4.7 Saída do `create_card`

- Contrato: sai `createCardInputSchema` e a entrada do mapa (seção 3).
- `agent-scope.ts`: sai o ramo de `create_card` e o `boardId` do tipo de entrada.
- `agent-tools.ts`: nada muda no código. Com a ferramenta fora do contrato, `isAgentContractTool("create_card")`
  é falso e a chamada responde `404 AGENT_TOOL_NOT_FOUND` (`agent-tools.ts:302-304`), igual a qualquer nome
  desconhecido.
- `mcp.ts`: `TOOL_DESCRIPTIONS.complete_stage` ganha uma frase sobre `suggestions`. O `tools/list` continua com
  as oito ferramentas.
- Testes: `agentToolScope.test.ts:43-50` sai; `agentToolsRoutes.test.ts:834-856` passa a esperar 404
  `AGENT_TOOL_NOT_FOUND` para `create_card`; `agentMcp.test.ts:102` troca o nome do caso (a lista não muda) e
  confere `suggestions` com `maxItems: 5` no schema do `complete_stage`.

### 5. Front

Sem rota nova. Componentes em `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/`.

- **Lista:** `(components)/SuggestionList.tsx`, novo. Recebe `event` (o `report`), `boardId`, `boardsDictionary`,
  `canDecide`, `onDraft?`, `onDismiss?` e a chave em andamento (`${eventId}-${index}`). Cada item:
  - título em `font-medium text-sm` e texto em `whitespace-pre-wrap break-words text-sm text-muted-foreground`,
    os dois como texto puro (nunca `SpecMarkdown`), como o `InfraPendingList`;
  - pendente e `canDecide`: `Button size="sm" variant="outline"` "Criar rascunho" e `Button size="sm"
    variant="ghost"` "Dispensar", com `aria-describedby` apontando para o título;
  - pendente sem `canDecide`: só o texto;
  - `drafted`: "Rascunho criado por {login} em {when}" e, com `draftSlug`, link "Abrir rascunho" para
    `COMMON_ROUTES(dictionary, locale).boards.card(boardId, draftSlug).url`;
  - `dismissed`: texto em tom apagado e "Dispensada por {login} em {when}".
- **Relatório** (`CardEventItem.tsx:323-342`): abaixo do bloco de `infraPending`, com `border-t pt-3`, o subtítulo
  "Tarefas sugeridas" e a `SuggestionList`, quando `event.suggestions.length > 0`.
- **Ações do item:** `CardEventActions` ganha `suggestions: { canDecide: boolean; pendingKey: string | null;
  onDraft: (eventId: string, index: number) => void; onDismiss: (eventId: string, index: number) => void }`.
  `CardActivityPanel.tsx` monta com `canTriggerStages(board.access.effectiveRole)` e as mutações. `EventBody`
  recebe `actions` (hoje recebe `Omit<…, "actions">`) só para repassar ao relatório.
- **Ação na linha do tempo:** `headline` usa as chaves novas de `timeline.actions`; `ActionEventBody`
  (`CardEventItem.tsx:255-285`) mostra `event.suggestion.title` como texto puro e, com `draftSlug`, o link para o
  rascunho.
- **Origem no rascunho:** `(components)/FollowupOrigin.tsx`, novo, com "Sugerida no card {title}" e link para
  `boards.card(boardId, cardSlug).url + "#" + eventAnchorId(eventId)`. Aparece no cabeçalho do
  `SpecDraftDetail.tsx`, abaixo de "pedida por…" (`:203-212`), e no topo do `RequestPanel.tsx`, que também aparece
  no card depois de aprovado.
- **Hooks** em `(hooks)/useCardEventCrud.tsx`:
  - `draftSuggestionMutation` (`{ eventId, index }`) chama `apiClient.boardCard.draftSuggestion`. Sucesso: toast
    "Rascunho criado em Rascunhos." ou, com `run: null`, "Rascunho criado, mas a escrita não começou. Abra o
    rascunho e rode de novo."; `setQueryData` do card novo em `queryKeys.boards.card(boardId, result.card.slug)`;
    invalida `cardEvents(boardId, slug)` e `cards(boardId)`.
  - `dismissSuggestionMutation` chama `apiClient.boardCard.dismissSuggestion`. Sucesso: toast "Sugestão
    dispensada."; invalida `cardEvents`.
  - Erro nos dois: `handleClientError` + `FormattedError` e invalida `cardEvents` (outra pessoa pode ter decidido antes).
- **Estados:** sem sugestão, o bloco não aparece. Botões desabilitados enquanto a chave do item está em andamento
  (o botão "Criar rascunho" usa `loading`). Erro: toast com a copy do `apiErrors` e recarga dos eventos, que
  mostra o estado real.

Linha de tela:
`Relatório da etapa · sugestões do agente · estados: sem sugestão (bloco oculto), pendentes com botões, pendentes só leitura (viewer), rascunho criado com link, dispensada, criando (botão em loading), erro (toast)`.

Direção visual: sem tela nova. Reusa `Button`, `Badge` e os tons `text-muted-foreground` dentro da direção travada
da `design-overhaul`. Sem motion nova. Não houve busca de referência visual (MCP da Uizze ausente).

### 6. i18n (pt-br)

Em `packages/internationalization/translations/apps/app/pages/common/boards.ts`:

```ts
cardDetail: {
  suggestions: {
    title: "Tarefas sugeridas",
    draft: "Criar rascunho",
    dismiss: "Dispensar",
    draftedBy: "Rascunho criado por {login} em {when}",
    dismissedBy: "Dispensada por {login} em {when}",
    openDraft: "Abrir rascunho",
    draftedToast: "Rascunho criado em Rascunhos.",
    draftedNotQueuedToast: "Rascunho criado, mas a escrita não começou. Abra o rascunho e rode de novo.",
    dismissedToast: "Sugestão dispensada.",
  },
  timeline: {
    actions: {
      suggestion_drafted: "{login} criou um rascunho a partir de uma sugestão",
      suggestion_dismissed: "{login} dispensou uma sugestão",
    },
  },
},
drafts: {
  detail: {
    followupFrom: "Sugerida no card {title}",
  },
},
```

Em `translations/packages/shared/utils.ts` (`apiErrors`):

- `CARD_SUGGESTION_NOT_FOUND: "Essa sugestão não está mais no relatório da etapa."`
- `CARD_SUGGESTION_ALREADY_DECIDED: "Alguém já decidiu essa sugestão. A lista foi atualizada."`

### 7. Autorização e segurança

- Criar e dispensar exigem `trigger` na API; a UI só esconde os botões (`canTriggerStages`). Viewer recebe 403
  do guard.
- Escopo: card do board pelo slug, evento do card, índice dentro da lista. Evento de outro card responde
  `CARD_SUGGESTION_NOT_FOUND` sem revelar se existe.
- O texto da sugestão veio de um agente que leu conteúdo não confiável. No relatório e na ação ele aparece como
  texto React puro. No rascunho ele vira `request.text`, que o `RequestPanel` renderiza com `SpecMarkdown`, igual
  ao pedido digitado e à proposta aceita da descoberta; o agente de escrita recebe esse texto como dado (regra 16).
  O clique da pessoa é a autorização para gastar a execução.
- O rascunho só nasce depois da reserva na transação: duplo clique, duas abas ou duas pessoas ao mesmo tempo
  produzem um rascunho e um `409 CARD_SUGGESTION_ALREADY_DECIDED`.
- Sem segredo novo, env nova ou regra do Firestore nova (a API usa Admin SDK).

### 8. Testes

| Nível | Arquivo | O que prova |
|---|---|---|
| contrato | `packages/kanban-contract/__tests__/agentContract.test.ts` | `complete_stage` aceita 5 sugestões e recusa 6; recusa título acima de 140 e texto acima de 1000; `create_card` não está em `AGENT_CONTRACT_TOOLS` |
| contrato | `packages/kanban-contract/__tests__/cardEvent.test.ts` | `suggestionTargetSchema` aceita índice 0..4 e recusa 5 |
| contrato | `packages/kanban-contract/__tests__/flowMetrics.test.ts` | as duas ações novas não contam como intervenção nem aprovação |
| contrato | `packages/kanban-contract/__tests__/kitSync.test.ts` | digest da versão 9 registrado; `.claude/` igual ao kit |
| mapper | `apps/api/__tests__/cardEventMapper.test.ts` | `suggestions` e `suggestionStates` lidos do `report` (item inválido, chave fora e status desconhecido descartados; ausente vira `[]`/`{}`); `suggestion` no `action` |
| mapper | `apps/api/__tests__/cardMapper.test.ts` | `request.followup` lido; incompleto vira `null` |
| lib | `apps/api/__tests__/cardEvents.test.ts` | `agentEventFromTool` grava `suggestions` no `report` |
| lib | `apps/api/__tests__/suggestionDraft.test.ts` (novo; `vi.mock` de `createSpecDraft`, `triggerStage` e do repositório) | reserva antes de criar; criação que falha ou lança devolve a reserva; sucesso liga `draftSlug`; fila recusada devolve `run: null` com o card |
| rota | `apps/api/__tests__/cardSuggestionsRoutes.test.ts` (novo; `vi.mock` do guard e dos repositórios; o `fakeCardEventRepository` ganha `updateSuggestionState`) | `draft`: 201 com card e ação `suggestion_drafted`; segunda chamada 409 `CARD_SUGGESTION_ALREADY_DECIDED` sem novo `createSpecDraft`; 404 `CARD_NOT_FOUND`; 404 `CARD_SUGGESTION_NOT_FOUND` (outro card, evento `update`, índice fora); 409/503 sem executor sem reservar; 400. `dismiss`: 200 com ação; repetir 200 sem ação; depois de `drafted`, 409. Viewer 403 nas duas |
| rota | `apps/api/__tests__/agentToolsRoutes.test.ts` | `complete_stage` com 6 sugestões responde 400 `VALIDATION_FAILED`; com 2, o `report` guarda as duas; `create_card` responde 404 `AGENT_TOOL_NOT_FOUND` |
| rota | `apps/api/__tests__/agentMcp.test.ts` | `tools/list` traz `suggestions` com `maxItems: 5` no `complete_stage` |
| lib | `apps/api/__tests__/agentToolsRoutes.test.ts` (o `get_card` de um rascunho) | `followup` repassado sem `eventId` |
| repositório | `apps/api/__tests__/cardSuggestions.emulator.test.ts` (novo) | duas reservas concorrentes no mesmo índice: uma vence, a outra recebe `ALREADY_DECIDED`; o mapa regravado mantém as outras chaves e o `Timestamp` volta como ISO. O teste de rota usa o fake e não prova a transação real |
| componente | `apps/app/__tests__/cardEventItem.test.tsx` | relatório com sugestões mostra título e texto; com `canDecide`, os dois botões chamam `onDraft`/`onDismiss` com `eventId` e índice; sem `canDecide`, sem botão; `drafted` mostra o link; `dismissed` mostra "Dispensada por" |
| componente | `apps/app/__tests__/cardEventItemAction.test.tsx` | ação `suggestion_drafted` mostra o título e o link do rascunho |
| componente | `apps/app/__tests__/specDraftDetail.test.tsx` | rascunho com `followup` mostra "Sugerida no card {title}" com link para o card de origem |
| hook | `apps/app/__tests__/useCardEventCrud.test.tsx` | as duas mutações chamam o SDK e invalidam eventos (e cards, no rascunho) |
| i18n | `apps/api/__tests__/apiErrorCodesTranslated.test.ts` (existente) | os dois códigos novos têm copy |

### 8.1 O que o `/test` vai percorrer

No emulador (`pnpm emulators` + `pnpm seed` + `pnpm dev`), com o GitHub falso:

1. Produzir o estado: um card com run ativa fecha com `complete_stage` (rota `/agent/tools/complete_stage`, como
   em `agentToolsRoutes.test.ts`) com `outcome: success` e duas sugestões. Repetir com seis sugestões e conferir
   `400 VALIDATION_FAILED`.
2. Relatório na linha do tempo mostra as duas sugestões com os botões.
3. "Criar rascunho" na primeira: toast; o card novo aparece em Rascunhos; a sugestão mostra "Rascunho criado por
   …" e "Abrir rascunho"; a linha do tempo do card de origem ganha a ação com o título.
4. Abrir o rascunho: o cabeçalho e a aba do pedido mostram "Sugerida no card {title}"; o link volta ao relatório
   do card de origem.
5. Clique duplo rápido em "Criar rascunho" numa sugestão nova (ou duas chamadas diretas à rota): um rascunho só,
   a outra chamada 409.
6. "Dispensar" na segunda: estado "Dispensada por …", ação na linha do tempo.
7. Como viewer: sugestões visíveis, sem botão; `POST .../suggestions/draft` e `.../dismiss` respondem 403.
8. `POST /agent/tools/create_card` responde 404 `AGENT_TOOL_NOT_FOUND`.

Temas claro e escuro, desktop e 390 px (o par de botões e o texto longo de uma sugestão não podem estourar a
largura do relatório).

### 9. Critérios de aceite

- [ ] CA1. `complete_stage` com até cinco sugestões grava todas no `report`; com seis responde `400 VALIDATION_FAILED`.
- [ ] CA2. O relatório da etapa mostra cada sugestão (título e texto, como texto puro) com "Criar rascunho" e "Dispensar" para quem tem `trigger`.
- [ ] CA3. "Criar rascunho" cria um card em Rascunhos com o texto da sugestão como pedido e enfileira a escrita da spec.
- [ ] CA4. O rascunho mostra "Sugerida no card {title}" com link para o relatório do card de origem.
- [ ] CA5. Depois do clique, a sugestão mostra "Rascunho criado por {login} em {when}" e o link para o rascunho; a linha do tempo do card de origem ganha a ação com o título.
- [ ] CA6. Duas chamadas de "Criar rascunho" para a mesma sugestão criam um rascunho só; a segunda responde `409 CARD_SUGGESTION_ALREADY_DECIDED`, com copy em pt-br.
- [ ] CA7. Se a criação do rascunho falha (slug, GitHub), a sugestão volta a pendente.
- [ ] CA8. "Dispensar" marca a sugestão, registra a ação na linha do tempo; repetir não cria outra ação.
- [ ] CA9. Viewer vê as sugestões sem os botões; as duas rotas respondem 403 para ele.
- [ ] CA10. Evento de outro card, evento que não é `report` ou índice fora respondem `404 CARD_SUGGESTION_NOT_FOUND`.
- [ ] CA11. `create_card` não está mais no contrato: a chamada responde `404 AGENT_TOOL_NOT_FOUND`, e o `CONTRACT.md` não a lista.
- [ ] CA12. Os trechos de `/review` e `/test` do kit e a regra do modo board dizem quando usar `suggestions` em vez de Pendências; `KIT_VERSION` = 9; `kitSync.test.ts` passa.
- [ ] CA13. Sinal de pronto: um `/review` que acha um bug fora do escopo termina com a sugestão no card, e o clique produz um card em Rascunhos com link para a origem.
- [ ] CA14. Métricas de fluxo não contam as ações novas.
- [ ] CA15. Claro, escuro e 390 px sem estouro no bloco de sugestões.

## Etapa 2: blueprint

### 10.1 Contrato (`packages/kanban-contract`)

```ts
// agentContract.ts
export const MAX_STAGE_SUGGESTIONS = 5;
export const MAX_SUGGESTION_TITLE = 140;
export const MAX_SUGGESTION_BODY = 1000;

/** A task outside the stage's scope the agent would turn into a card; a person decides. */
export const stageSuggestionSchema = z.object({
    title: z.string().trim().min(1).max(MAX_SUGGESTION_TITLE),
    body: z.string().trim().min(1).max(MAX_SUGGESTION_BODY),
});
export type StageSuggestion = z.infer<typeof stageSuggestionSchema>;

export const completeStageInputSchema = z.object({
    ...
    infraPending: ...,
+   suggestions: z.array(stageSuggestionSchema).max(MAX_STAGE_SUGGESTIONS).optional(),
    checksReport: ...,
});

-export const createCardInputSchema = z.object({ ... });
 export const AGENT_CONTRACT_TOOLS = {
     ...
-    create_card: createCardInputSchema,
     get_discovery: getDiscoveryInputSchema,
     propose_spec: proposeSpecInputSchema,
 } as const;
-/** `create_card` stays out until a card can be born outside the sync of the repository's specs. */
 export const AGENT_MCP_TOOLS = [ ... ] as const satisfies readonly AgentContractTool[];

// cardEvent.ts
export const CARD_ACTIONS = [ ..., "infra_pending_done", "infra_pending_reopened",
    "suggestion_drafted", "suggestion_dismissed" ] as const;
export const SUGGESTION_STATUSES = ["drafted", "dismissed"] as const;
export type SuggestionStatus = (typeof SUGGESTION_STATUSES)[number];
export const suggestionTargetSchema = z.object({
    eventId: z.string().min(1).max(MAX_EVENT_ID),
    index: z.number().int().min(0).max(MAX_STAGE_SUGGESTIONS - 1),
});
export type SuggestionTargetInput = z.infer<typeof suggestionTargetSchema>;

// flowMetrics.ts
    suggestion_drafted: null,
    suggestion_dismissed: null,

// agentResults.ts
export type AgentCardRequest = { ...; proposal: AgentCardProposal | null;
    /** Set when the draft was born from a suggestion in another card's stage report. */
    followup: { cardSlug: string; cardTitle: string } | null };

// kit.ts
export const KIT_VERSION = 9;
```

Se `AGENT_MCP_TOOLS` passar a ter os mesmos nomes de `AGENT_CONTRACT_TOOLS`, ele continua existindo: a ordem dele
é a do `tools/list` e o teste do MCP confere essa ordem.

### 10.2 SDK

```ts
// types/board/cardEvent.ts
export type SuggestionStateDTO = {
    status: SuggestionStatus;
    byLogin: string;
    at: string;
    /** The draft the suggestion became; `null` while it is created and on a dismissed one. */
    draftSlug: string | null;
};
// report: + suggestions: StageSuggestion[]; + suggestionStates: Record<number, SuggestionStateDTO>;
// action: + suggestion: { title: string; draftSlug: string | null } | null;
export type SuggestionTargetRequest = SuggestionTargetInput;
export type DraftSuggestionResultDTO = { event: CardEventViewDTO; card: CardDTO; run: RunDTO | null };

// types/board/card.ts (CardRequestDTO)
    /** Set when the draft came from a suggestion in another card's stage report. */
    followup: { cardSlug: string; cardTitle: string; eventId: string } | null;

// actions/boardCard/action.ts
async draftSuggestion(boardId: string, slug: string, body: SuggestionTargetRequest): Promise<DraftSuggestionResultDTO> {
    const { data } = await this.client.request<Response<DraftSuggestionResultDTO>>({
        url: `${cardPath(boardId, slug)}/suggestions/draft`, method: "POST", data: body,
    });
    return data.data;
}
async dismissSuggestion(boardId: string, slug: string, body: SuggestionTargetRequest): Promise<CardEventViewDTO> {
    const { data } = await this.client.request<Response<CardEventViewDTO>>({
        url: `${cardPath(boardId, slug)}/suggestions/dismiss`, method: "POST", data: body,
    });
    return data.data;
}
```

### 10.3 API

```ts
// app/(routes)/boards/[id]/cards/[slug]/suggestions/draft/route.ts
type CardRouteParams = { id: string; slug: string };

/** Turns one suggestion of a stage report into a draft; a second click on it is refused. */
export const POST = requireBoardApi<CardRouteParams>("trigger", async (req, ctx) => {
    const body = await parseRequestJson(req);
    if (!body.ok) return body.response;
    const parsed = parseSuggestionTarget(body.value);
    if (!parsed.ok) return parsed.response;
    const choice = await chooseExecutorFor(ctx.profile.id, new Date(), ctx.board.config.specAuthoring,
        { boardId: ctx.board.id, stageKey: SPEC_STAGE_KEY });
    if (!choice.ok) return executorRefusal(choice.refusal);
    const github = getGithubClient();
    if (!github) return githubAppNotConfiguredResponse();
    const card = await cardRepository.findBySlug(ctx.board.id, ctx.params.slug);
    if (!card) return errorResponse("CARD_NOT_FOUND", HTTP_STATUS.NOT_FOUND);
    const by = { userId: ctx.profile.id, login: ctx.member.login };
    let drafted: Awaited<ReturnType<typeof draftFromSuggestion>>;
    try {
        drafted = await draftFromSuggestion({ board: ctx.board, source: card, ...parsed.value, by, github });
    } catch (error) {
        const response = githubErrorResponse(error);
        if (!response) throw error;
        return response;
    }
    if (!drafted.ok) return errorResponse(drafted.code, drafted.status);
    await recordCardAction(ctx, card, "suggestion_drafted",
        { suggestion: { title: drafted.suggestion.title, draftSlug: drafted.card.slug } });
    const data: DraftSuggestionResultDTO = {
        event: toCardEventView(drafted.event, ctx.profile.id),
        card: toCardDTO(drafted.card),
        run: drafted.run === null ? null : toRunDTO(drafted.run),
    };
    return Response.json({ data }, { status: HTTP_STATUS.CREATED });
});
```

`executorRefusal` repete o mapeamento de `drafts/route.ts:44-50`. Se o `/develop` achar que três rotas fazem o
mesmo (rascunho, proposta e sugestão), extrai para `apps/api/(shared)/lib/orchestrator/executor-choice.ts`; não é
obrigatório.

```ts
// (shared)/lib/suggestion-draft.ts
export async function draftFromSuggestion(input: {
    board: Pick<BoardDTO, "id" | "config" | "repository" | "stageSettings">;
    source: CardRecord;
    eventId: string;
    index: number;
    by: RunPerson;
    github: GithubClient;
    now?: Date;
}): Promise<
    | { ok: false; code: string; status: number }
    | { ok: true; event: CardEventDTO; suggestion: StageSuggestion; card: CardRecord; run: RunRecord | null }
> {
    // 1. reserva: updateSuggestionState(plan: current === null ? drafted(by, now) : ALREADY_DECIDED)
    // 2. createSpecDraft({ text: `${title}\n\n${body}`, title, followup: { cardSlug, cardTitle, eventId }, ... })
    //    erro ou !ok → updateSuggestionState(plan: remove a chave) e devolve/relança
    // 3. updateSuggestionState(plan: { ...current, draftSlug })
    // 4. triggerStage({ slug, stageKey: SPEC_STAGE_KEY, by, trigger: "drag" })
}
```

Payload e respostas:

```json
// POST /boards/b1/cards/followup-suggestions/suggestions/draft
{ "eventId": "ev_report_1", "index": 0 }

// 201
{ "data": {
    "event": { "id": "ev_report_1", "type": "report",
      "suggestions": [{ "title": "Corrigir o toast duplicado na tela de membros", "body": "MembersTable.tsx:88 chama successAlert duas vezes." }],
      "suggestionStates": { "0": { "status": "drafted", "byLogin": "octocat", "at": "2026-12-19T15:00:00.000Z", "draftSlug": "corrigir-o-toast-duplicado-na" } },
      "...": "..." },
    "card": { "slug": "corrigir-o-toast-duplicado-na", "lane": "drafts",
      "request": { "followup": { "cardSlug": "followup-suggestions", "cardTitle": "Agente sugere tarefas…", "eventId": "ev_report_1" }, "...": "..." },
      "...": "..." },
    "run": { "id": "r9", "stageKey": "spec", "...": "..." } } }

// 409
{ "error": { "code": "CARD_SUGGESTION_ALREADY_DECIDED" } }
```

Forma do `report` depois de uma escolha de cada:

```ts
{
  type: "report",
  suggestions: [{ title: "…", body: "…" }, { title: "…", body: "…" }],
  suggestionStates: {
    "0": { status: "drafted", by: { userId: "u1", login: "octocat" }, at: Timestamp, draftSlug: "corrigir-o-toast" },
    "1": { status: "dismissed", by: { userId: "u1", login: "octocat" }, at: Timestamp, draftSlug: null },
  },
  ...
}
```

Pseudo-diff do mapper:

```diff
 export type CardEventDocument = {
     ...
     infraPendingDone: Record<string, InfraPendingDoneDocument> | null;
+    suggestions: StageSuggestion[] | null;
+    suggestionStates: Record<string, SuggestionStateDocument> | null;
+    /** On a suggestion action: which suggestion it was and the draft it became. */
+    suggestion: { title: string; draftSlug: string | null } | null;
@@ cardEventDocument
+        suggestions: write.suggestions ?? null,
+        suggestionStates: null,
+        suggestion: write.suggestion ?? null,
@@ toDTO case "report"
+                    suggestions: asSuggestions(row.suggestions),
+                    suggestionStates: asSuggestionStates(row.suggestionStates),
@@ toDTO case "action"
+                    suggestion: asActionSuggestion(row.suggestion),
```

Pseudo-diff do `card-events.ts`:

```diff
                     infraPending: event.input.infraPending ?? [],
+                    suggestions: event.input.suggestions ?? [],
```

Pseudo-diff do `spec-draft.ts`:

```diff
 export function newDraftDocument(input: {
     ...
     proposal?: CardRequestDTO["proposal"];
+    followup?: CardRequestDTO["followup"];
@@
             proposal: input.proposal ?? null,
+            followup: input.followup ?? null,
```

e `createSpecDraft` repassa `followup`.

### 10.4 App

```
boards/(components)/
  SuggestionList.tsx       novo: sugestões de um relatório, com ou sem botões
  FollowupOrigin.tsx       novo: "Sugerida no card {title}" com link
  CardEventItem.tsx        bloco de sugestões no relatório; título e link na ação
  CardActivityPanel.tsx    monta actions.suggestions (canTriggerStages + mutações)
  SpecDraftDetail.tsx      FollowupOrigin abaixo de "pedida por…"
  RequestPanel.tsx         FollowupOrigin no topo
boards/(hooks)/
  useCardEventCrud.tsx     draftSuggestionMutation, dismissSuggestionMutation
```

Pseudo-diff do relatório:

```diff
                     {event.infraPending.length > 0 ? ( ... ) : null}
+                    {event.suggestions.length > 0 ? (
+                        <div className="flex flex-col gap-2 border-t pt-3">
+                            <h3 className="font-medium text-sm">{detailCopy.suggestions.title}</h3>
+                            <SuggestionList
+                                boardsDictionary={boardsDictionary}
+                                event={event}
+                                {...actions.suggestions}
+                            />
+                        </div>
+                    ) : null}
```

### 10.5 Kit, `.claude` e documentação

Regra do modo board, `kit/.claude/rules/board-mode.md` e `.claude/rules/board-mode.md` (mesmo texto), item novo em
§4 logo depois do de `infraPending`:

> Trabalho fora do escopo da tarefa que você recomendaria virar outra tarefa (bug em outra tela, teste que falta,
> refatoração que não cabe aqui) vai em `complete_stage.suggestions`: até 5, cada uma com `title` (até 140
> caracteres) e `body` (até 1.000) dizendo o problema, onde está (`arquivo:linha`) e por que importa. Só o que
> você recomendaria virar tarefa; o resto fica fora. O board mostra cada uma no relatório, e uma pessoa cria o
> rascunho ou dispensa. Não repita as sugestões em **Pendências**.

E, no molde do `summary`, `**Pendências:** o que ficou para depois e não virou sugestão nem pendência de infraestrutura.`

Trechos `board-mode` de `kit/commands/review.md` e `kit/commands/test.md` (e os mesmos trechos em
`.claude/commands/review.md` e `.claude/commands/test.md`), um item novo em cada:

- `/review`: `- Achado fora do escopo da tarefa que não bloqueia (bug vizinho, teste que falta, refatoração) →
  complete_stage.suggestions (§4 da regra), não Pendências.`
- `/test`: `- Defeito ou teste faltando fora do escopo da tarefa → complete_stage.suggestions (§4 da regra), não
  Pendências; defeito da tarefa continua sendo needs_rework.`

Depois: `KIT_VERSION` 9, `kit/.kanban/kit-version` com `9`, `node kit/apply.mjs . --update --yes` na raiz e o digest
novo em `MANAGED_DIGESTS[9]` (rodar o teste e copiar o valor esperado).

`docs/board/CONTRACT.md`:

- linha 61: "`tools/list` traz oito ferramentas" (o texto atual diz seis e cita `create_card`);
- linha 84: `suggestions?` na entrada do `complete_stage` (até 5; `title` até 140, `body` até 1.000) e, na coluna do
  board, "ficam no evento `report`; o relatório no card mostra cada uma, e quem tem `trigger` cria o rascunho
  (`POST /boards/{id}/cards/{slug}/suggestions/draft`) ou dispensa (`.../suggestions/dismiss`)";
- linha 88: sai a linha de `create_card`;
- linha 134: sai "(ou `boardId` no `create_card`)";
- linha 141: sai "`create_card`;" da lista de `AGENT_TOOL_NOT_AVAILABLE`;
- tabela de respostas: `get_card.request.followup`.

`docs/board/DECISIONS.md:104-105`: a frase sobre o `kanban.create_card` do Cline Kanban ganha "No board, o agente
sugere no `complete_stage` e uma pessoa transforma em rascunho".

### 10.6 Ordem de implementação e commits

1. `feat(kanban-contract): stage suggestions in complete_stage and suggestion actions` (agentContract, cardEvent,
   flowMetrics, agentResults + testes).
2. `refactor(kanban-contract): drop create_card from the agent contract` (agentContract + `agent-scope.ts` e os
   testes da API que citam a ferramenta não compilam sem isso: se o pacote e a API precisarem ir juntos, o commit
   vira `refactor: drop create_card from the agent contract` com os dois).
3. `feat(sdk): suggestion actions and DTO fields`.
4. `feat(api): store stage suggestions on the report` (card-events, mapper, `card.mapper` `followup`,
   `agentRequestOf`, descrição no MCP + testes).
5. `feat(api): create a draft from a suggestion or dismiss it` (repositório, `suggestion-draft.ts`,
   `spec-draft.ts`, schema, duas rotas, `recordCardAction` + testes de rota, lib e emulador).
6. `feat(app): suggestions in the stage report with draft and dismiss` (`SuggestionList`, `CardEventItem`,
   `CardActivityPanel`, hooks + testes).
7. `feat(app): show the origin card on a draft born from a suggestion` (`FollowupOrigin`, `SpecDraftDetail`,
   `RequestPanel` + teste).
8. `feat(internationalization): suggestion copy and error codes`.
9. `feat(kanban-contract): board-mode rule and review/test commands use suggestions` (kit, `.claude/rules`,
   `.claude/commands`, `KIT_VERSION`, `kit-version`, digest). Um commit só porque o teste de sincronia exige tudo junto.
10. `docs(board): suggestions in the agent contract, create_card removed`.
11. `docs(features): followup-suggestions`.

Env nova: nenhuma.

### 11. Riscos

- **Kit antigo nos repositórios importados:** continuam sem mandar sugestões até atualizar o kit; o board aceita o
  campo ausente. O aviso de kit desatualizado aparece com a versão 9.
- **Reserva órfã:** se a API cair entre a reserva e a devolução, a sugestão fica `drafted` sem rascunho. É o mesmo
  risco aceito em `acceptProposal`; a pessoa ainda lê o texto e pode criar o rascunho à mão pelo botão de novo
  pedido.
- **Ruído:** o teto de 5 e o texto do kit ("só o que você recomendaria virar tarefa") limitam. Dispensar é um clique.
- **Custo:** cada rascunho dispara uma escrita de spec. O clique é a autorização, como na proposta da descoberta.
- **Índice como chave:** o `report` gravado não muda, então a posição da sugestão é estável.
- **Contenção:** a spec declara `contends_on` em `agent-tools.ts`, `agentContract.ts` e `CONTRACT.md`. Outra spec
  em andamento que suba `KIT_VERSION` conflita no número e no digest; quem entrar depois resolve no merge da base.

### 12. Pendências de infraestrutura

Nenhuma. Sem índice, regra do Firestore, variável de ambiente ou credencial nova. Os repositórios importados
precisam rodar `node kit/apply.mjs <repo> --update` para os agentes passarem a mandar sugestões; isso é a
atualização normal do kit, que o board já avisa.

### 13. Decisões tomadas sem você

| # | Decisão | Regra | Produto |
|---|---|---|---|
| D1 | Sugestões entram como campo `suggestions` do `complete_stage`, guardadas no evento `report`, e `create_card` sai do contrato. O código confirma o caminho: `infraPending` já faz o mesmo, e `create_card` nunca foi implementada. | spec | não |
| D2 | O estado de cada sugestão fica no próprio `report`, em `suggestionStates` por posição (`drafted` ou `dismissed`, com quem e quando), no molde de `infraPendingDone`. Sem coleção nova. | repo_pattern | não |
| D3 | "Criar rascunho" reserva a sugestão numa transação antes de criar o card e devolve a reserva se a criação falha, como `acceptProposal`. Duplo clique cria um rascunho só; o segundo recebe 409 `CARD_SUGGESTION_ALREADY_DECIDED`. | repo_pattern | não |
| D4 | Limites: até 5 sugestões, título até 140 caracteres (o mesmo teto do título do card), texto até 1.000. | least_impact | sim |
| D5 | O pedido do rascunho é "título + linha em branco + texto" da sugestão; o título vira o título do card e o slug sai dele. O rascunho guarda `request.followup` (slug, título e evento do card de origem) e mostra "Sugerida no card {title}" com link para o relatório. | repo_pattern | sim |
| D6 | Dispensar é definitivo no MVP (sem desfazer). Dispensar de novo responde 200 sem ação nova; pedir rascunho de uma dispensada responde 409. | least_impact | sim |
| D7 | Duas rotas, `POST .../suggestions/draft` e `.../suggestions/dismiss`, ambas com `requireBoardApi("trigger")`. | least_impact | não |
| D8 | As escolhas viram as ações `suggestion_drafted` e `suggestion_dismissed` na linha do tempo do card de origem, com o título e o link do rascunho; ficam fora das métricas de fluxo. | repo_pattern | não |
| D9 | Os botões ficam no relatório da etapa, na linha do tempo do card. A tela do ciclo não lista sugestões nesta entrega. | spec | sim |
| D10 | Rótulos: "Tarefas sugeridas", "Criar rascunho", "Dispensar", "Rascunho criado por {login} em {when}", "Dispensada por {login} em {when}", "Abrir rascunho", "Sugerida no card {title}". | repo_pattern | sim |
| D11 | Depois da remoção, `create_card` responde `404 AGENT_TOOL_NOT_FOUND`, como qualquer nome fora do contrato, em vez do 501 de hoje. | least_impact | não |
| D12 | A regra do modo board ganha o item de `suggestions` em §4, e os trechos de `/review` e `/test` mandam usar sugestões para achado fora do escopo, em vez de Pendências. `KIT_VERSION` 8 → 9. | spec | não |
