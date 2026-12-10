# Plano: pendências de infraestrutura no card, marcáveis e lembradas antes do merge

- **Spec:** [`specs/features/infra-pending-checklist.md`](../../../../specs/features/infra-pending-checklist.md)
- **Branch:** `feat/infra-pending-checklist`
- **Modo:** board, dentro de um ciclo. Sem perguntas: as decisões estão na seção 13, cada uma com a regra usada.

## Etapa 1: análise

### 1. Contexto

O agente já pode mandar `infraPending` no `complete_stage` de qualquer etapa, e a API grava a lista no evento
`report`. Só a tela do ciclo mostra essa lista, em texto e sem estado. Num card disparado à mão a pendência
fica no markdown do relatório, ninguém marca o que já foi feito, e a confirmação do merge não lembra de nada.

**Objetivo:** a pendência aparece no relatório da etapa, no painel da PR do card (com "Marcar como feita") e na
confirmação do merge (só as abertas). A marca grava quem e quando, aparece na linha do tempo e vale também na
tela do ciclo.

**Corte de MVP (da spec, sem mudança):**

1. A regra do modo board, no kit e neste repositório, pede `infraPending` em toda etapa que encontrar trabalho
   fora do código.
2. O relatório da etapa no card mostra as pendências daquela etapa.
3. O painel da PR lista as pendências do card, cada uma com "Marcar como feita"; a marca grava quem e quando e
   entra na linha do tempo.
4. A confirmação de "Fazer merge" lista as abertas. O merge continua liberado.
5. Marcar exige `trigger`, checado na API.

**Fora de escopo (da spec):** página do board com as pendências de todos os cards; bloquear o merge com pendência
aberta; transformar pendência em spec; ler ou escrever o `docs/PRE-PRODUCTION.md` do repositório importado.
Também fica fora: juntar pendências repetidas entre etapas (a spec já diz que a pessoa marca as duas).

**Apps impactados:** `packages/kanban-contract`, `packages/sdk`, `apps/api`, `apps/app`,
`packages/internationalization`, `kit/` e `.claude/rules/`, `docs/board/CONTRACT.md`.

### 1.1 Fontes e conferência da spec

| Afirmação da spec | No código | Situação |
|---|---|---|
| `agentContract.ts:108-124`: `complete_stage` aceita `infraPending` | `completeStageInputSchema` em `packages/kanban-contract/src/agentContract.ts:110-127`; campo em `:115-118`; limites `MAX_INFRA_PENDING = 10` e `MAX_INFRA_PENDING_TEXT = 300` em `:29-30` | Linhas deslocadas em 2; fato correto |
| `card-events.ts:118` grava no `report` | `apps/api/(shared)/lib/card-events.ts:118` | Correto |
| `cycle-detail.ts:48-57` lista no ciclo | `apps/api/(shared)/lib/cycle-detail.ts:48-58` | Correto |
| `CycleInfraPending.tsx:60-69` | `apps/app/.../boards/(components)/CycleInfraPending.tsx:60-69` | Correto |
| `CardEventItem.tsx:281-288`: relatório sem `infraPending` | `apps/app/.../boards/(components)/CardEventItem.tsx:281-288` | Correto |
| `board-mode.md:63` pede só no ciclo | `kit/.claude/rules/board-mode.md:62-64` e `.claude/rules/board-mode.md:62-64` (iguais) | Correto |
| `docs/PRE-PRODUCTION.md` "já tem 73 linhas de itens" | 67 itens com caixa (`- [`) num arquivo de 662 linhas | Número errado; o argumento continua de pé |

Outros fatos que o plano usa:

- O padrão de "estado de uma pessoa sobre um item de um relatório" já existe: `decisionReviews` no próprio
  evento `report`, indexado pela posição (`apps/api/(shared)/mappers/card-event.mapper.ts:46-53`, `:75`, `:206-235`),
  gravado numa transação em `cardEventRepository.reviewDecision`
  (`apps/api/(shared)/repositories/card-event.repository.ts:440-505`) e exposto em
  `CardEventDTO` (`packages/sdk/src/types/board/cardEvent.ts:91`). A marca de feito segue esse molde.
- Ação de pessoa na linha do tempo: `recordCardAction` (`apps/api/(shared)/lib/activity-log.ts:28-55`) grava um
  evento `action` via `appendPersonAction` (`card-event.repository.ts:268-292`), que também move o `updatedAt` do
  card. As ações conhecidas estão em `CARD_ACTIONS` (`packages/kanban-contract/src/cardEvent.ts:19-27`).
- Toda ação nova tem de ser classificada em `CARD_ACTION_GROUP` (`packages/kanban-contract/src/flowMetrics.ts:34-42`),
  senão não compila; `personEventGroup` já devolve `null` para o que não conta.
- O detalhe do card já carrega todos os eventos: `GET .../cards/[slug]/events`
  (`apps/api/app/(routes)/boards/[id]/cards/[slug]/events/route.ts`) com `listByCard` sem limite
  (`card-event.repository.ts:113-127`), e os componentes leem com `useListCardEvents`, como faz
  `CardPendingQuestions.tsx:34`. O painel da PR deriva as pendências daí, sem rota de leitura nova.
- Guard: `requireBoardApi("trigger")`, como em `apps/api/app/(routes)/boards/[id]/cycles/[cycleId]/decisions/route.ts:9-10`.
  No app, `canTriggerStages(board.access.effectiveRole)` (`packages/kanban-contract/src/roles.ts:47`), já usado em
  `CardPullRequest.tsx:561` e `CycleDetailClient.tsx:150`.
- Mudança na regra do kit exige subir `KIT_VERSION` (`packages/kanban-contract/src/kit.ts:1`, hoje `6`), gravar o
  número em `kit/.kanban/kit-version` e registrar o novo digest em `MANAGED_DIGESTS`
  (`packages/kanban-contract/__tests__/kitSync.test.ts:18-25`). O mesmo teste exige `.claude/` igual ao kit
  (`:80-88`).

Referências não lidas: nenhuma. A spec não tem link externo, Figma nem print.

### 2. Dados (Firestore)

Coleção `cardEvent` (`CARD_EVENT_TABLE`). Sem coleção nova, sem índice novo, sem consulta nova.

**Campo novo no evento `report`:**

| Campo | Tipo | Default | Por quê |
|---|---|---|---|
| `infraPendingDone` | `Record<string, { by: RunPerson; at: Date }> \| null` | `null` em todo documento novo (`cardEventDocument`) | Estado de feito por pendência, chave = posição em `infraPending`, como `decisionReviews` |

- Ausência da chave = aberta. Desmarcar remove a chave do mapa (o mapa inteiro é regravado na transação, como em
  `reviewDecision`).
- Documentos antigos não têm o campo: o mapper lê `undefined`/`null` como `{}`. Não há migração.
- O texto das pendências continua no `infraPending` que o agente mandou. A marca nunca muda o texto.

**Evento `action` da marca:** duas ações novas em `CARD_ACTIONS`: `infra_pending_done` e `infra_pending_reopened`.
O evento guarda o texto da pendência no campo `infraPending` que o documento já tem (lista de um item), para a
linha do tempo mostrar qual foi marcada sem procurar o relatório. O evento herda o `expiresAt` de 180 dias das
ações de pessoa (`boardActivityExpiresAt`); o estado de feito fica no `report`, que não expira.

**Consultas:** nenhuma nova. A leitura do card usa `listByCard`; a do ciclo usa `listByCycle` (já existente).
`listPersonEventsSince` (métricas de fluxo) passa a trazer também essas ações e as ignora (seção 4.5).

### 3. Contrato

**`@repo/kanban-contract`**

- `cardEvent.ts`: `CARD_ACTIONS` ganha `"infra_pending_done"` e `"infra_pending_reopened"`.
- `flowMetrics.ts`: `CARD_ACTION_GROUP` passa a `Record<CardAction, "intervention" | "approval" | null>`, com as
  duas ações novas em `null`. `personEventGroup` não muda de assinatura.
- `agentContract.ts` (perto do `completeStageInputSchema`): `markInfraPendingInputSchema`
  `{ eventId: string 1..128, index: int 0..MAX_INFRA_PENDING-1, done: boolean }` e o tipo `MarkInfraPendingInput`.

**`@repo/sdk`**

- `types/board/cardEvent.ts`:
  - `InfraPendingDoneDTO = { byLogin: string; at: string }`.
  - variante `report` ganha `infraPendingDone: Record<number, InfraPendingDoneDTO>`;
  - variante `action` ganha `infraPendingText: string | null` (só nas duas ações novas; `null` nas outras);
  - `MarkInfraPendingRequest = MarkInfraPendingInput`.
- `types/board/cycle.ts`: `CycleInfraPendingDTO` ganha `index: number` e `done: InfraPendingDoneDTO | null`.
- `actions/boardCard/action.ts`: `markInfraPending(boardId, slug, body): Promise<CardEventViewDTO>`
  (`POST ${cardPath}/infra-pending`), no molde de `answer` (`:240-254`).

Quem quebra na compilação: `CardEventItem.headline` (o `timelineCopy.actions[event.action]` exige as chaves
novas no dicionário), fixtures de `report`/`action` nos testes (`cardEventMapper.test.ts`, `cycleDetail.test.ts`,
`cycleInfraPending.test.tsx`, `cycleDetailClient.test.tsx`, `cardEventItem*.test.tsx`), `CARD_ACTION_GROUP`.

### 4. API

#### 4.1 Rota e guard

`POST /boards/[id]/cards/[slug]/infra-pending` em
`apps/api/app/(routes)/boards/[id]/cards/[slug]/infra-pending/route.ts`, com `requireBoardApi("trigger")`.
O guard já resolve o papel efetivo (regra 13). Escopo: o card pelo slug no board (`cardRepository.findBySlug`);
o evento tem de ser `report` deste card e o índice tem de existir em `infraPending`.

#### 4.2 Validação

`parseMarkInfraPending(body)` em `apps/api/(shared)/validation/card-event.schema.ts`, com o schema do contrato
(regra 12) e `VALIDATION_FAILED` 400, no molde de `parseReviewCycleDecision`
(`apps/api/(shared)/validation/cycle.schema.ts:24-36`). Body via `parseRequestJson`.

#### 4.3 Persistência

`cardEventRepository.setInfraPendingDone({ cardId, eventId, index, done, by, at })`, numa transação:

1. lê o evento; recusa com `CARD_INFRA_PENDING_NOT_FOUND` se não existe, está apagado, não é `report`, é de
   outro card ou `index >= infraPending.length`;
2. calcula o mapa novo (põe `{ by, at }` ou remove a chave);
3. se nada mudou (já feita e `done: true`, ou já aberta e `done: false`), devolve `{ ok: true, changed: false, event }`
   sem escrever;
4. senão grava `infraPendingDone` e `updatedAt` no evento, `updatedAt` no card e `bumpBoardInTransaction`, e
   devolve `{ ok: true, changed: true, event }`.

O id do evento passa por `isUsableDocumentId`, como em `reviewDecision`.

Mapper (`card-event.mapper.ts`): `CardEventDocument.infraPendingDone`, `null` em `cardEventDocument`;
`asInfraPendingDone(row.infraPendingDone)` no `report` (descarta chave fora de `0..MAX_INFRA_PENDING-1` e valor sem
`by`/`at` válidos; `byLogin` via `toRunPerson`, `at` via `normalizeFirestoreInstant`); `infraPendingText` no
`action` a partir de `asInfraPending(row.infraPending)[0] ?? null`.

#### 4.4 Erros

| `error.code` | Status | Quando | `apiErrors` |
|---|---|---|---|
| `VALIDATION_FAILED` | 400 | body inválido | já existe |
| `CARD_NOT_FOUND` | 404 | slug não existe no board | já existe |
| `CARD_INFRA_PENDING_NOT_FOUND` | 404 | evento não é `report` do card ou índice fora | **novo** |
| (guard) | 401/403 | sem sessão ou papel abaixo de `trigger` | já existem |

#### 4.5 Linha do tempo e métricas

Com `changed: true`, a rota chama `recordCardAction(ctx, card, done ? "infra_pending_done" : "infra_pending_reopened", { infraPendingText })`.
`recordCardAction` ganha esse campo opcional no `detail` e o repassa como `infraPending: [text]`. Ele já engole
falha de escrita (`activity-log.ts:24-25`): a marca vale mesmo que o evento de ação não grave.

Nas métricas de fluxo, `personEventGroup` devolve `null` para as duas ações, e `flow-metrics` já ignora `null`
(`flowMetrics.ts:301-310`).

#### 4.6 Tela do ciclo

`toCycleDetail` (`cycle-detail.ts:48-58`) passa a mandar `index` e `done` (de `event.infraPendingDone[index]`).
A tela do ciclo lê os mesmos eventos, então a marca feita no card aparece no ciclo e vice-versa.

### 5. Front

Sem rota nova. Componentes em `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/`.

- **Derivação:** `(components)/infraPendingOf.ts` com `infraPendingOf(events): CardInfraPendingItem[]`, uma linha
  por texto de cada `report` (`eventId`, `index`, `stageKey`, `text`, `done`, `at`), na ordem dos eventos. As
  abertas vêm antes das feitas.
- **Lista compartilhada:** `(components)/InfraPendingList.tsx`. Recebe os itens, `config` (para o nome da coluna
  via `stageColumnName`), `canMark`, `onToggle?` e o item em andamento. Cada linha: texto em
  `whitespace-pre-wrap break-words` (texto puro, nunca markdown), nome da etapa em `text-muted-foreground text-xs`,
  e, se feita, "Feita por {login} em {when}" com o texto riscado em tom apagado. Com `canMark && onToggle`, um
  `Button size="sm" variant="ghost"` "Marcar como feita" ou "Reabrir". Sem os dois, a linha é só leitura.
- **Relatório na linha do tempo** (`CardEventItem.tsx:281-288`): abaixo do `SpecMarkdown`, quando
  `event.infraPending.length > 0`, um subtítulo "Pendências de infraestrutura" e a lista em modo leitura, com o
  estado de feito. Sem botão aqui (seção 13, D4).
- **Ação na linha do tempo:** `headline` usa as chaves novas de `timeline.actions`; o `EventBody` da `action`
  passa a mostrar `infraPendingText` como texto puro quando não é `null` (hoje devolve `null` em `:264-266`).
- **Painel da PR** (`CardPullRequest.tsx`): lê `useListCardEvents(board.id, card.slug)` e, quando há pendência,
  mostra a seção "Pendências de infraestrutura" entre `PullRequestDetails` e `OpenPullRequestState`, com todas as
  pendências do card (abertas primeiro) e o botão para quem tem `canTriggerStages`. Viewer vê a lista sem botão.
  A seção aparece com a PR em qualquer estado (aberta, mergeada, fechada).
- **Confirmação do merge** (`CardPullRequest.tsx:427-464`): com pendência aberta, depois do
  `AlertDialogDescription`, um bloco "Pendências abertas ({count})" com os textos (até 10 por relatório; sem
  corte extra) e a nota "O merge segue liberado. Confira se cada uma já foi feita no ambiente de destino." Sem
  pendência aberta, o diálogo fica como hoje. O botão de confirmar não muda.
- **Tela do ciclo** (`CycleInfraPending.tsx`): usa `InfraPendingList` por grupo de spec, com o botão para
  `canTrigger` (já calculado em `CycleDetailClient.tsx:150`), mantendo o agrupamento e o estado vazio atuais.
- **Hook:** `markInfraPendingMutation` em `(hooks)/useBoardCardCrud.tsx`, variáveis
  `{ slug, eventId, index, done }`, chama `apiClient.boardCard.markInfraPending`. Sucesso: toast "Pendência
  marcada como feita." ou "Pendência reaberta.", e invalida `queryKeys.boards.cardEvents(boardId, slug)` e
  `queryKeys.boards.cycles(boardId)`. Erro: `handleClientError` + `FormattedError`, e invalida os eventos
  (alguém pode ter marcado antes).

Estados: lista vazia não renderiza seção (no relatório e no painel); na tela do ciclo o `EmptyState` atual
continua. Carregando: o painel usa os eventos já buscados pela página (`page.tsx:48` faz prefetch); sem eventos
ainda, a seção não aparece. Erro do toggle: toast e recarga dos eventos.

### 6. i18n (pt-br)

Em `packages/internationalization/translations/apps/app/pages/common/boards.ts`:

```ts
cardDetail: {
  infraPending: {
    title: "Pendências de infraestrutura",
    markDone: "Marcar como feita",
    reopen: "Reabrir",
    doneBy: "Feita por {login} em {when}",
    markedToast: "Pendência marcada como feita.",
    reopenedToast: "Pendência reaberta.",
  },
  pullRequest: {
    mergeConfirm: {
      openInfraPending: "Pendências abertas ({count})",
      openInfraPendingNote: "O merge segue liberado. Confira se cada uma já foi feita no ambiente de destino.",
    },
  },
  timeline: {
    actions: {
      infra_pending_done: "{login} marcou uma pendência de infraestrutura como feita",
      infra_pending_reopened: "{login} reabriu uma pendência de infraestrutura",
    },
  },
},
```

Em `translations/packages/shared/utils.ts` (`apiErrors`):
`CARD_INFRA_PENDING_NOT_FOUND: "Essa pendência não está mais no relatório da etapa."`

`cycles.detail.infra.description` (`boards.ts:834-835`) segue valendo. O `aria-label` do botão inclui o texto
da pendência só se o botão ficar ambíguo numa lista; como cada botão fica na própria linha, o rótulo visível
basta.

### 7. Autorização e segurança

- Marcar exige `trigger` na API (`requireBoardApi("trigger")`); a UI só esconde o botão. Viewer recebe 403 do guard.
- Escopo: card do board pelo slug; evento do card; índice dentro da lista. Id de evento de outro card ou board
  responde `CARD_INFRA_PENDING_NOT_FOUND`, sem revelar se existe.
- O texto da pendência veio de um agente que leu conteúdo não confiável (regra 16). Renderização só como texto
  React (nunca `SpecMarkdown`, nunca `dangerouslySetInnerHTML`), como já faz `CycleInfraPending.tsx:60-62`.
  O board não executa nada a partir dele.
- Nenhum segredo novo; nenhuma env nova.

### 8. Testes

| Nível | Arquivo | O que prova |
|---|---|---|
| contrato | `packages/kanban-contract/__tests__/agentContract.test.ts` | `markInfraPendingInputSchema` aceita índice 0..9, recusa 10, recusa `done` ausente |
| contrato | `packages/kanban-contract/__tests__/flowMetrics.test.ts` | as duas ações novas não contam como intervenção nem aprovação |
| contrato | `packages/kanban-contract/__tests__/kitSync.test.ts` | digest da versão 7 registrado; `.claude/` igual ao kit (já existente, só atualizado) |
| mapper | `apps/api/__tests__/cardEventMapper.test.ts` | `infraPendingDone` lido do `report` (chave fora do intervalo descartada, valor inválido descartado, ausente vira `{}`); `infraPendingText` no `action` |
| lib | `apps/api/__tests__/cycleDetail.test.ts` | `index` e `done` no `CycleInfraPendingDTO` |
| rota | `apps/api/__tests__/cardInfraPendingRoute.test.ts` (novo, `vi.mock` do guard e dos repositórios, fake de `cardEventRepository` ganha `setInfraPendingDone`) | 200 marca e grava ação; segunda marca igual não grava ação; desmarcar grava `infra_pending_reopened`; 404 `CARD_NOT_FOUND`; 404 `CARD_INFRA_PENDING_NOT_FOUND` (evento de outro card, `update`, índice fora); 400 `VALIDATION_FAILED`; 403 para viewer |
| repositório | `apps/api/__tests__/cardInfraPending.emulator.test.ts` (novo) | a transação regrava o mapa sem perder as outras chaves e o `Timestamp` volta como ISO pelo mapper. O teste de rota usa o fake e não prova a escrita real |
| componente | `apps/app/__tests__/cardEventItem.test.tsx` | relatório com pendências mostra a lista e "Feita por"; sem pendência, nada; ação nova mostra o texto |
| componente | `apps/app/__tests__/cardPullRequest.test.tsx` | lista com botão para operator, sem botão para viewer; diálogo do merge lista só as abertas e some o bloco sem abertas; confirmar ainda chama o merge |
| componente | `apps/app/__tests__/cycleInfraPending.test.tsx` | estado de feito e botão com `canTrigger` |
| hook | `apps/app/__tests__/useBoardCardCrud.test.tsx` | `markInfraPendingMutation` chama o SDK e invalida eventos do card e ciclos |
| i18n | `apps/api/__tests__/apiErrorCodesTranslated.test.ts` (existente) | `CARD_INFRA_PENDING_NOT_FOUND` tem copy |

### 8.1 O que o `/test` vai percorrer

No emulador (`pnpm emulators` + `pnpm seed` + `pnpm dev`), com o GitHub falso:

1. Um card com PR aberta e um relatório com duas pendências. Se o seed não tiver, o `/test` produz o estado
   pela ferramenta `complete_stage` com `infraPending` (rota `/agent/tools/complete_stage`, como os testes de
   `agentToolsRoutes.test.ts:733-756`), num card disparado fora de ciclo.
2. Relatório na linha do tempo mostra as duas pendências.
3. Painel da PR: "Marcar como feita" na primeira; a linha muda para "Feita por …"; a linha do tempo ganha
   "marcou uma pendência de infraestrutura como feita" com o texto.
4. "Fazer merge": o diálogo lista só a segunda. Cancelar. "Reabrir" a primeira; o diálogo volta a listar as duas.
5. Como viewer: lista visível, sem botão. Uma chamada direta à rota responde 403.
6. Tela de um ciclo com pendência: a marca feita no card aparece lá, e o botão funciona.

Temas claro e escuro, desktop e 390 px (diálogo do merge com lista longa não pode estourar a largura).

### 9. Critérios de aceite

- [ ] CA1. `complete_stage` com `infraPending` fora de ciclo: o relatório no card mostra cada pendência como texto puro.
- [ ] CA2. O painel da PR lista as pendências do card, abertas primeiro, cada uma com o nome da etapa.
- [ ] CA3. Operator marca uma pendência: a linha mostra "Feita por {login} em {data}", e a linha do tempo ganha a ação com o texto.
- [ ] CA4. Marcar de novo a mesma pendência não cria outra ação na linha do tempo.
- [ ] CA5. "Reabrir" volta a pendência para aberta e registra a ação de reabrir.
- [ ] CA6. A confirmação do merge lista só as abertas, com a nota de que o merge segue liberado; sem abertas, o diálogo fica como antes; o merge funciona nos dois casos.
- [ ] CA7. Viewer vê as listas e não vê o botão; `POST .../infra-pending` como viewer responde 403.
- [ ] CA8. Índice fora da lista, evento de outro card ou evento que não é `report` responde 404 `CARD_INFRA_PENDING_NOT_FOUND`, com copy em pt-br.
- [ ] CA9. A tela do ciclo mostra o mesmo estado de feito e permite marcar a quem tem `trigger`.
- [ ] CA10. A regra do modo board (kit e `.claude/`) pede `infraPending` em qualquer etapa; `KIT_VERSION` = 7; `kitSync.test.ts` passa.
- [ ] CA11. Métricas de fluxo não contam as ações novas como intervenção nem aprovação.
- [ ] CA12. Claro, escuro e 390 px sem estouro de largura no painel e no diálogo.

## Etapa 2: blueprint

### 10.1 Contrato (`packages/kanban-contract`)

```ts
// cardEvent.ts
export const CARD_ACTIONS = [
    "move", "trigger", "rerun", "approve_stage", "stop", "approve_spec", "discard_spec",
    "infra_pending_done", "infra_pending_reopened",
] as const;

// flowMetrics.ts
const CARD_ACTION_GROUP: Record<CardAction, "intervention" | "approval" | null> = {
    ...,
    infra_pending_done: null,
    infra_pending_reopened: null,
};

// agentContract.ts
const MAX_EVENT_ID = 128;
export const markInfraPendingInputSchema = z.object({
    eventId: z.string().min(1).max(MAX_EVENT_ID),
    index: z.number().int().min(0).max(MAX_INFRA_PENDING - 1),
    done: z.boolean(),
});
export type MarkInfraPendingInput = z.infer<typeof markInfraPendingInputSchema>;
```

Conferir se `MAX_EVENT_ID` já existe exportado em `cycle.ts:269`; se sim, exportar de lá e reutilizar em vez de
duplicar.

### 10.2 SDK

```ts
// types/board/cardEvent.ts
export type InfraPendingDoneDTO = { byLogin: string; at: string };
// report: + infraPendingDone: Record<number, InfraPendingDoneDTO>;
// action: + infraPendingText: string | null;
export type MarkInfraPendingRequest = MarkInfraPendingInput;

// types/board/cycle.ts
export type CycleInfraPendingDTO = {
    eventId: string; slug: string; stageKey: string | null; text: string; at: string;
    index: number;
    done: InfraPendingDoneDTO | null;
};

// actions/boardCard/action.ts
async markInfraPending(boardId: string, slug: string, body: MarkInfraPendingRequest): Promise<CardEventViewDTO> {
    const { data } = await this.client.request<Response<CardEventViewDTO>>({
        url: `${cardPath(boardId, slug)}/infra-pending`,
        method: "POST",
        data: body,
    });
    return data.data;
}
```

### 10.3 API

```ts
// app/(routes)/boards/[id]/cards/[slug]/infra-pending/route.ts
type CardRouteParams = { id: string; slug: string };

/** Marks one infrastructure item of a stage report as done, or opens it again. */
export const POST = requireBoardApi<CardRouteParams>("trigger", async (req, ctx) => {
    const body = await parseRequestJson(req);
    if (!body.ok) return body.response;
    const parsed = parseMarkInfraPending(body.value);
    if (!parsed.ok) return parsed.response;
    const card = await cardRepository.findBySlug(ctx.board.id, ctx.params.slug);
    if (!card) return errorResponse("CARD_NOT_FOUND", HTTP_STATUS.NOT_FOUND);
    const result = await cardEventRepository.setInfraPendingDone({
        cardId: card.id,
        boardId: card.boardId,
        ...parsed.value,
        by: { userId: ctx.profile.id, login: ctx.member.login },
        at: new Date(),
    });
    if (!result.ok) return errorResponse(result.code, HTTP_STATUS.NOT_FOUND);
    if (result.changed) {
        await recordCardAction(ctx, card,
            parsed.value.done ? "infra_pending_done" : "infra_pending_reopened",
            { infraPendingText: result.text });
    }
    return Response.json({ data: toCardEventView(result.event, ctx.profile.id) });
});
```

`recordCardAction` hoje recebe `detail?: { requestedExecutor }`; passa a
`detail?: { requestedExecutor?: RequestedExecutor; infraPendingText?: string }`, e grava
`infraPending: detail?.infraPendingText ? [detail.infraPendingText] : null`.

Payload e resposta:

```json
// POST /boards/b1/cards/infra-pending-checklist/infra-pending
{ "eventId": "ev_report_1", "index": 0, "done": true }

// 200
{ "data": { "id": "ev_report_1", "type": "report", "infraPending": ["Criar GITHUB_APP_ID na Vercel."],
  "infraPendingDone": { "0": { "byLogin": "octocat", "at": "2026-12-10T16:00:00.000Z" } }, "...": "..." } }

// 404
{ "error": { "code": "CARD_INFRA_PENDING_NOT_FOUND" } }
```

Forma do documento depois da marca:

```ts
{
  type: "report",
  infraPending: ["Criar GITHUB_APP_ID na Vercel.", "Publicar firestore.rules."],
  infraPendingDone: { "0": { by: { userId: "u1", login: "octocat" }, at: Timestamp } },
  ...
}
```

Pseudo-diff do mapper:

```diff
 export type CardEventDocument = {
     ...
     infraPending: string[] | null;
+    infraPendingDone: Record<string, InfraPendingDoneDocument> | null;
     decisionReviews: Record<string, DecisionReviewDocument> | null;
@@ cardEventDocument
         infraPending: write.infraPending ?? null,
+        infraPendingDone: null,
@@ toDTO case "report"
                     infraPending: asInfraPending(row.infraPending),
+                    infraPendingDone: asInfraPendingDone(row.infraPendingDone),
@@ toDTO case "action"
                     requestedExecutor: asRequestedExecutor(row.requestedExecutor),
+                    infraPendingText: asInfraPending(row.infraPending)[0] ?? null,
```

Pseudo-diff do `cycle-detail.ts`:

```diff
-            ? event.infraPending.map((text) => ({
+            ? event.infraPending.map((text, index) => ({
                   eventId: event.id,
                   ...
                   text,
                   at: event.createdAt,
+                  index,
+                  done: event.infraPendingDone[index] ?? null,
               }))
```

`setInfraPendingDone` devolve
`{ ok: true; changed: boolean; event: CardEventDTO; text: string } | { ok: false; code: "CARD_INFRA_PENDING_NOT_FOUND" }`.

### 10.4 App

```
boards/(components)/
  infraPendingOf.ts            novo: eventos → itens do card, abertas primeiro
  InfraPendingList.tsx         novo: lista compartilhada (leitura ou com botão)
  CardEventItem.tsx            relatório com a lista; ação com o texto
  CardPullRequest.tsx          seção no painel; bloco no diálogo do merge
  CycleInfraPending.tsx        usa InfraPendingList, recebe canMark e onToggle
boards/(hooks)/
  useBoardCardCrud.tsx         markInfraPendingMutation
boards/(pages)/[id]/cycles/[cycleId]/
  CycleDetailClient.tsx        repassa canTrigger e a mutação ao CycleInfraPending
```

Pseudo-diff do diálogo do merge:

```diff
                         </AlertDialogDescription>
+                        {openInfra.length > 0 ? (
+                            <div className="flex flex-col gap-2 text-sm">
+                                <p className="font-medium">{fillMessage(copy.mergeConfirm.openInfraPending, { count: openInfra.length })}</p>
+                                <ul className="flex max-h-60 flex-col gap-1 overflow-y-auto">
+                                    {openInfra.map((item) => <li className="whitespace-pre-wrap break-words" key={`${item.eventId}-${item.index}`}>{item.text}</li>)}
+                                </ul>
+                                <p className="text-muted-foreground text-xs">{copy.mergeConfirm.openInfraPendingNote}</p>
+                            </div>
+                        ) : null}
                     </AlertDialogHeader>
```

`openInfra` vem de `infraPendingOf(events).filter((item) => item.done === null)`, calculado em
`PullRequestActions` com `useListCardEvents`.

Direção visual: sem tela nova. Tudo reutiliza `Card`, `Button`, `AlertDialog`, `EmptyState` e os tons
`text-muted-foreground`, `text-success` do design system, dentro da direção travada da `design-overhaul`. Sem
motion nova. Não houve busca de referência visual (MCP da Uizze ausente). Linha de tela:
`Painel da PR · pendências do card · estados: sem pendência (seção oculta), abertas, todas feitas, erro no toggle (toast)`.

### 10.5 Kit e `.claude`

Em `kit/.claude/rules/board-mode.md` e `.claude/rules/board-mode.md` (mesmo texto nos dois):

- Tirar de §2.1 o item de `infraPending` (linhas 62-64).
- Em §4, antes de "Termine **sempre** com `mcp__kanban__complete_stage`", um item novo:

  > Trabalho fora do código que a etapa encontrou (variável de ambiente, credencial, bucket, índice, regra a
  > publicar, permissão do GitHub App) vai em `complete_stage.infraPending`, em qualquer etapa, dentro ou fora
  > de um ciclo: uma por item, até 10 de até 300 caracteres. O board mostra no relatório, no painel da PR e na
  > confirmação do merge, e a pessoa marca cada uma como feita. Repita na seção **Pendências** do `summary` só
  > o que não for de infraestrutura.

- `KIT_VERSION` 6 → 7 (`packages/kanban-contract/src/kit.ts:1`), `kit/.kanban/kit-version` com `7`, e o digest
  novo em `MANAGED_DIGESTS[7]` (`kitSync.test.ts`), calculado rodando o teste e copiando o valor esperado.
- Rodar `node kit/apply.mjs . --check` (o teste faz isso) para confirmar `.claude/` igual ao kit.

Documentação: `docs/board/CONTRACT.md:83` troca "a tela do ciclo lista por spec" por "o card mostra no relatório,
no painel da PR e na confirmação do merge; a tela do ciclo lista por spec; uma pessoa com `trigger` marca cada uma
como feita (`POST /boards/{id}/cards/{slug}/infra-pending`)".

### 10.6 Ordem de implementação e commits

1. `feat(kanban-contract): infra pending mark schema and timeline actions` (cardEvent, flowMetrics, agentContract + testes).
2. `feat(sdk): mark infra pending action and DTO fields`.
3. `feat(api): store infra pending done state on stage reports` (mapper, repositório, cycle-detail + testes, emulador).
4. `feat(api): route to mark infra pending items` (schema, rota, `recordCardAction` + teste de rota).
5. `feat(app): infra pending list in report, PR panel and cycle screen` (+ testes de componente e hook).
6. `feat(app): list open infra pending in merge confirmation`.
7. `feat(internationalization): infra pending copy and error code`.
8. `feat(kanban-contract): board-mode rule asks infra pending on every stage` (kit, `.claude/rules`, `KIT_VERSION`, digest). Commit único porque o teste de sincronia exige os três juntos.
9. `docs(board): infra pending in the agent contract`.
10. `docs(features): infra-pending-checklist`.

Env nova: nenhuma.

### 11. Riscos

- **Kit antigo nos repositórios importados:** continuam mandando `infraPending` só em ciclo até atualizar o kit.
  O aviso de kit desatualizado aparece com a subida para 7.
- **Índice como chave:** a marca aponta para a posição em `infraPending`. O agente não reescreve um `report`
  gravado, então a posição não muda.
- **Métricas de fluxo:** `listPersonEventsSince` traz as ações novas, e o limite dessa consulta passa a ser dividido
  com elas. O volume esperado (poucas marcas por card) não muda o resultado de forma visível.
- **Pendência repetida entre etapas:** fica duplicada, como a spec aceita.
- **Painel da PR depende dos eventos carregados:** o detalhe do card já faz prefetch dos eventos; fora do detalhe
  (lista do board) o painel não existe.

### 12. Pendências de infraestrutura

Nenhuma. Sem índice, regra do Firestore, variável de ambiente ou credencial nova.

### 13. Decisões tomadas sem você

| # | Decisão | Regra | Produto |
|---|---|---|---|
| D1 | A confirmação do merge só lista as pendências abertas e não pede segundo clique; o merge continua liberado. | spec | sim |
| D2 | A tela do ciclo usa a mesma marca de feito, com o mesmo botão, para não haver dois estados. | spec | sim |
| D3 | O estado de feito fica no próprio evento `report`, num mapa por posição (`infraPendingDone`), no molde de `decisionReviews`. Sem coleção nova. | repo_pattern | não |
| D4 | O botão de marcar fica no painel da PR e na tela do ciclo; o relatório na linha do tempo mostra a lista com o estado, sem botão. | spec | sim |
| D5 | O painel da PR lista todas as pendências do card (abertas primeiro) e oferece "Reabrir" nas feitas; o diálogo do merge mostra só as abertas. Assim desmarcar tem onde acontecer. | least_impact | sim |
| D6 | Rótulos visíveis: "Pendências de infraestrutura", "Marcar como feita", "Reabrir", "Feita por {login} em {when}", "Pendências abertas ({count})". | repo_pattern | sim |
| D7 | Marca e desmarca viram as ações `infra_pending_done` e `infra_pending_reopened` na linha do tempo, com o texto da pendência; ficam fora das métricas de fluxo. | least_impact | não |
| D8 | Marcar de novo o que já está no mesmo estado responde 200 sem gravar ação nova. | least_impact | não |
| D9 | Uma rota só, `POST .../infra-pending` com `done: boolean`, para marcar e desmarcar. | least_impact | não |
| D10 | A leitura das pendências do card sai dos eventos já carregados pelo detalhe; não há rota de leitura nova. | least_impact | não |
| D11 | A regra do modo board move o item de `infraPending` de §2.1 para §4 (vale em qualquer etapa), com `KIT_VERSION` 7. | spec | não |
| D12 | A spec cita "73 linhas de itens" no `PRE-PRODUCTION.md`; o arquivo tem 67 itens com caixa. Corrigido aqui; o argumento da spec não muda. | policy | não |
