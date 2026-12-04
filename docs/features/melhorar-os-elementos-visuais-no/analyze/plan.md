# Plano: ícone de quem age no selo de status e selo de ciclo nos cards pendentes

Spec de origem: `specs/features/melhorar-os-elementos-visuais-no.md` (o `/spec --sync` move para
`docs/features/melhorar-os-elementos-visuais-no/spec.md` na entrega). O card veio do board, então `proposed`
vale como aprovada. Problema, corte de MVP e as quatro decisões da spec são decisão de produto e não foram
reabertos aqui. O plano parte de `main` em `069de2a4`.

## Etapa 1: análise

### 1. Contexto

O board já sabe de quem é a vez em cada card (`cardTurn`, `packages/kanban-contract/src/run.ts:258`), mas o
selo só diz isso por cor e texto. "Rodando em mac-mini" (azul) e "Aguardando você" (amarelo) têm o mesmo
formato (`CardTurnBadge.tsx:52-107`), e o mesmo vale para "Escrevendo" e "Spec pronta" nos Rascunhos
(`draftCardStatus.ts:7-26`). Os estados de espera usam um `ClockIcon` (`CardTurnBadge.tsx:76`).

O card pendente de um ciclo não tem marca: o `CycleBadge` só aparece com `card.cycleId`
(`BoardCardItem.tsx:88-90`), e o `cycleId` só entra no card quando a etapa dispara. Quem arrasta esse card
roda a etapa fora do ciclo, e o ciclo depois falha o item ou roda a primeira etapa de novo
(`orchestrator/cycle.ts:169-200`).

Objetivos, na ordem da spec:

1. Ícone de robô no selo quando a vez é da IA ("Rodando", "Rodando em <runner>", "Na fila", "Esperando
   runner", "Nova tentativa em…", "Escrevendo"). O robô substitui o relógio.
2. Ícone de pessoa quando a vez é sua ("Sua vez", "Falhou", "Aguardando você", "Spec pronta").
3. "Parado" e os selos de Concluído sem ícone.
4. O ícone aparece em colunas, modo lista, detalhe do card, detalhe do rascunho e tabela de progresso do
   ciclo. Cor, ponto e texto ficam como estão. O ícone tem `aria-hidden`.
5. Selo "Ciclo · na fila" em todo card cujo item está `pending` num ciclo `queued` ou `running`. O card que
   o ciclo já roda continua com "Ciclo". Os dois selos levam à página do ciclo.
6. O selo de pendente some quando o item começa, é pulado ou o ciclo para ou termina.
7. O diálogo de disparo (`TriggerStageDialog`) avisa quando o card está pendente num ciclo. A pessoa confirma
   e a etapa roda; a API não bloqueia.

Fora do escopo (da spec): filtro "só minha vez", mudar cores ou a faixa lateral dos cards, reordenar ou
tirar spec do ciclo pelo card. Também fica fora: selo de ciclo no detalhe do card (a spec pede o selo nas
colunas e no modo lista) e ícone no selo de ciclo.

Corte de MVP: o da spec, inteiro. São duas fatias independentes (ícone e selo de ciclo) que cabem numa
entrega só, sem mudança de API.

Apps impactados: `apps/app` e `packages/internationalization`. Nenhuma mudança em `packages/kanban-contract`,
`packages/sdk` ou `apps/api` (ver decisão central abaixo). Docs: uma linha em `docs/design/README.md`.

Papel no board: nada muda. Ler ciclos exige `view` (`cycles/route.ts:9`), o mesmo papel de ler o board.
Disparar continua exigindo `trigger`; o aviso é só texto no diálogo.

Dependências externas e env: nenhuma. Nenhuma dependência nova: `lucide-react@0.548.0` já está no
`apps/app/package.json:29` e tem `BotIcon` e `UserIcon` (o `UserIcon` já representa "você" no
`ProfileDropdown.tsx:86`).

Genérico ou específico: tudo é apresentação do board e fica em `apps/app`. A regra de vez continua no
contrato (`cardTurn`); a tradução de vez em ícone é decisão de tela.

### 1.1 Fontes lidas

- A spec inteira, incluindo "Decisões" (respondidas no card em 2026-12-02).
- `docs/design/README.md` (padrões de card, linha 101-105) e `docs/board/SCREENS.md` (o selo de ciclo vem de
  `cycle-runs`). Nenhum dos dois define ícone de vez; o plano acrescenta a linha no README de design.
- `.claude/cycle-policy.md`: mudanças mínimas, sem dependência nova, corrigir no componente compartilhado
  quando o mesmo ajuste aparece em 3 ou mais lugares.
- Referências não lidas: nenhuma. A spec não aponta Figma nem print.

### 2. Dados (Firestore)

N/A. Nenhuma coleção, campo ou consulta nova. A página do board passa a ler a lista de ciclos que já existe
(`GET /boards/:id/cycles`, `cycle.repository.ts:91-97`).

### 3. Contrato `@repo/sdk`

N/A. `CycleDTO` (`packages/sdk/src/types/board/cycle.ts:22-37`) já traz `status` e `items[].slug/status`, que
é tudo o que a derivação precisa. `apiClient.boardCycle.list` já existe.

### 4. API

N/A. Nenhuma rota, schema ou `error.code` novo. O disparo manual continua sem bloqueio, como a spec decidiu.

### 5. Front (`apps/app`)

#### 5.1 Decisão central: como o card sabe que está pendente num ciclo

Duas formas possíveis:

- (a) A página do board lê os ciclos com `useListBoardCycles` e deriva no cliente o mapa
  `slug → cycleId` dos itens `pending` em ciclos ativos.
- (b) A API grava um campo no card (ex.: `pendingCycleId`) ao criar o ciclo e limpa quando o item sai de
  `pending`.

Recomendação: (a).

| Critério | (a) derivar no cliente | (b) campo no card |
|----------|------------------------|-------------------|
| Mudança | Só `apps/app`. | Contrato do card, `CardDTO`, mapper, e escrita em três transações: `createOnBoard` (`cycle.repository.ts:113-174`), `applyAdvance` (`:180-226`, para item que começa ou é pulado) e `stop` (`:272-329`). Mais o caminho `onFailure: stop` (`skipPending`, `kanban-contract/src/cycle.ts:154-162`) e card apagado ou órfão. |
| Consistência | A fonte é o próprio documento do ciclo. Item que começa, é pulado ou ciclo que para ou termina já aparece certo na próxima leitura; não há estado para limpar. | Cada transição que tira o item de `pending` precisa limpar o campo. Esquecer um caminho deixa o selo preso. |
| Atualização | A lista de ciclos faz polling de 15 s enquanto há ciclo `queued`/`running` (`cycleRefetch.ts:4-20`) e para quando nenhum está ativo. Criar e parar ciclo pelo app invalida a lista na hora (`useBoardCycleCrud.tsx:23-31`). | Viria pela lista de cards, que só faz polling enquanto há card rodando (`hasActiveRun.ts:41-44`). |
| Custo | Uma leitura de todos os ciclos do board (só filtro por `boardId`, sem índice composto) a cada 15 s enquanto há ciclo ativo. Com ciclo nenhum ativo, nenhuma leitura extra depois da primeira. | Nenhuma leitura extra, mas escrita em até 10 cards na criação do ciclo. |

O custo de (a) cresce com o histórico de ciclos do board: 30 ciclos lidos a cada 15 s dão 7.200 leituras por
hora de ciclo, por aba aberta. A tela de ciclos e a busca já pagam isso hoje (`BoardSearchDialog.tsx:114`,
`BoardCyclesClient.tsx:39`). Gatilho para revisar: um board com mais de 50 ciclos guardados. Aí a correção é
um filtro `status in [queued, running]` no `GET /cycles`, sem mudar o card.

A mesma derivação já existe em `NewCycleClient.tsx:144-155` (slugs em ciclo ativo, para tirar da lista de
candidatas). O plano cria a função pura e não mexe nesse arquivo (mudança mínima).

#### 5.2 Ícone por vez

Função pura nova, `turnActor.ts`, com três tabelas exaustivas (`Record` tipado, então o `tsc` acusa estado
novo sem ícone):

| Origem | `agent` (robô) | `person` (pessoa) | `null` (sem ícone) |
|--------|----------------|-------------------|--------------------|
| `CardTurnStatus["kind"]` (`cardTurnStatus.ts:13-20`) | `running`, `retry`, `queued`, `waiting_runner` | `your_turn`, `failed` | `none` |
| `CardState` (`CardStateBadge.tsx:11-17`) | `queued`, `running` | `waiting_input`, `failed` | `idle` |
| `SpecDraftStatus` (`draftCardStatus.ts:7-16`) | `writing` | `waiting`, `ready`, `failed` | `idle` |

O componente `TurnActorIcon` desenha `BotIcon` ou `UserIcon` com `aria-hidden`, `data-turn-actor` e
`shrink-0`, ou nada. O `Badge` já dimensiona o `svg` filho direto em `size-3` (`badge.tsx:7`).

Onde entra:

- `CardTurnBadge.tsx`: robô em `running` (depois do ponto, antes do texto truncado) e no lugar do
  `ClockIcon` em `retry`/`queued`/`waiting_runner`; pessoa em `your_turn`. `failed` e `none` já delegam
  ao `CardStateBadge`.
- `CardStateBadge.tsx`: ícone por estado. Cobre o "Falhou" e o "Parado" do `CardTurnBadge` e a tabela de
  progresso do ciclo (`CycleProgressTable.tsx:64`) sem tocar nela.
- Rascunhos, nos três pontos que montam o selo: `DraftCardControls.tsx:39-45`, `BoardListView.tsx:67-73` e
  `SpecDraftDetail.tsx:209-211`. Cada um ganha uma linha `<TurnActorIcon actor={draftTurnActor(status)} />`.
  Não criei um `DraftStatusBadge` porque os três diferem em `dot`/`pulse` (o detalhe mostra ponto até em
  `idle` e não pulsa), e a spec manda manter ponto e cor como estão.

Concluído continua sem selo de vez: `BoardCardItem.tsx:112` e `BoardListView.tsx:85` já não desenham
`CardTurnBadge` em `lane === "done"`, e o selo "Entregue no repositório" não usa `turnActor`.

#### 5.3 Selo de ciclo

Função pura nova, `cardCycleMark.ts`:

- `pendingCycleBySlug(cycles)`: mapa `slug → cycleId` dos itens `pending` em ciclos com
  `isCycleActive(status)` (`kanban-contract/src/cycle.ts:245`).
- `cardCycleMark(card, pendingBySlug)`: `{ cycleId, pending: false }` quando `card.cycleId` existe (vence
  sempre); `{ cycleId, pending: true }` quando o slug está no mapa; `null` no resto.

Componente novo `CycleBadge.tsx` (sai de `BoardCardItem.tsx:80-96`), que recebe `link: { href, pending } |
null` e desenha `Badge asChild` com `next/link`, `draggable={false}` (o card é arrastável) e hover. Texto
"Ciclo" ou "Ciclo · na fila".

A página monta o link: `BoardClient` chama `useListBoardCycles(id)`, faz `useMemo` do mapa e passa
`cycleLinkOf(card)` (com `routes.boards.cycle(id, cycleId).url`, `paths.ts:78`) para `BoardColumns` →
`ColumnCard` → `BoardCardItem` e para `BoardListView` → `ListSection` → `SectionBody` → `ListCardRow` →
`RowBadges`. A prop é opcional nos componentes, para não quebrar os testes que já renderizam
`BoardListView` e `BoardCardItem` sem ela. Erro na leitura de ciclos não vira erro da página: a lista
volta `[]` e o board só fica sem o selo de pendente.

#### 5.4 Aviso no diálogo de disparo

`useStageRunDialogs` chama `useListBoardCycles(boardId)` e passa `cycles` ao `TriggerStageDialog`. Assim o
aviso vale no board e no detalhe do card (`CardDetailClient.tsx:648`) sem mudar os dois chamadores. No board
a query tem a mesma chave da que o `BoardClient` abre, então o React Query faz uma requisição só.

O diálogo calcula `cardCycleMark(request.card, pendingCycleBySlug(cycles))?.pending` e, quando verdadeiro,
mostra um parágrafo no mesmo estilo do aviso de coluna cheia (`TriggerStageDialog.tsx:181-188`). O aviso
aparece nos três tipos de disparo (`drag`, `rerun`, `approve`): um card pendente que já foi arrastado à mão
antes pode receber "Rodar de novo" e continua pendente no ciclo. Confirmar chama `onConfirm` como hoje.

#### 5.5 Estados

| Estado | O que a tela mostra |
|--------|---------------------|
| Lista de ciclos carregando | Board normal, sem "Ciclo · na fila" até a lista chegar. |
| Lista de ciclos com erro | Board normal, sem selo de pendente e sem aviso no diálogo. |
| Nenhum ciclo ativo | Sem selo de pendente; "Ciclo" segue aparecendo para card com `cycleId`. |
| Item muda de `pending` para `running` | Até 15 s com "Ciclo · na fila" ou sem selo, até as duas listas (cards e ciclos) se alinharem. Com `cycleId` no card, "Ciclo" vence. |

### 6. i18n (pt-br)

Bloco `board.card` e `trigger` de `packages/internationalization/translations/apps/app/pages/common/boards.ts`:

```ts
board: {
    card: {
        cycleBadge: "Ciclo",                    // já existe (:259)
        cycleBadgePending: "Ciclo · na fila",   // novo
    },
},
trigger: {
    cyclePending:                               // novo
        "Esta spec está na fila de um ciclo. Rodar agora tira ela do fluxo do ciclo: quando chegar a vez dela, o ciclo dispara a primeira etapa de novo ou conta a spec como falha.",
},
```

Nenhuma entrada em `apiErrors`: não há `error.code` novo.

### 7. Autorização e segurança

Nada novo. A lista de ciclos é lida com o mesmo guard (`requireBoardApi("view")`) por quem já vê o board.
O disparo segue protegido pela rota de runs; o aviso não muda o que a API aceita. Nenhum segredo entra na
tela.

### 8. Testes

Todos em `apps/app/__tests__/`, Vitest com jsdom. Nenhum precisa de emulador: não há consulta, regra ou
serialização nova.

| Arquivo | Nível | O que prova |
|---------|-------|-------------|
| `turnActor.test.ts` (novo) | Unit puro | Cada `kind` de `CardTurnStatus`, cada `CardState` e cada `SpecDraftStatus` dá o ator da tabela 5.2. |
| `cardCycleMark.test.ts` (novo) | Unit puro | Pendente em ciclo `running` e em ciclo `queued` marca; item `running`/`done`/`skipped`/`failed` não marca; ciclo `finished`/`stopped` não marca; `card.cycleId` vence com `pending: false`; lista vazia dá `null`. |
| `cardTurnBadge.test.tsx` (novo) | Componente | Robô em "Rodando em <runner>", "Na fila", "Esperando runner" e "Nova tentativa em…"; pessoa em "Sua vez" e "Falhou"; nada em "Parado"; nenhum relógio. Asserção por `data-turn-actor` e texto do selo inalterado. |
| `triggerStageDialog.test.tsx` (estende) | Componente | Com `cycles` que tem o slug `pending` num ciclo ativo, o aviso aparece; com o item `running` ou o ciclo `finished`, não aparece; clicar em confirmar com o aviso na tela chama `onConfirm` com o pedido. É o teste que a spec pede. |
| `cardPullRequest.test.tsx` ou `cycleBadge.test.tsx` (novo) | Componente | `BoardCardItem` com `cycleLink` pendente mostra "Ciclo · na fila" como link para `/boards/<id>/cycles/<cycleId>`; com `cycleId` mostra "Ciclo"; sem link, nada. |
| `boardListView.test.tsx` (estende) | Componente | A linha da lista mostra o selo de ciclo quando `cycleLinkOf` devolve link, e o rascunho "Escrevendo" leva robô. |
| `draftCardControls.test.tsx` (estende) | Componente | Robô em "Escrevendo", pessoa em "Aguardando você", "Spec pronta" e "Falhou". |

Comando: `pnpm --filter app test`, depois `pnpm test` na raiz.

### 9. O que o `/test` vai percorrer

Ambiente: `pnpm emulators`, `pnpm seed`, `pnpm dev`, board com executor `fake` (o seed já cria), e
`NEXT_PUBLIC_BOARD_REFETCH_MS=1000` para os estados aparecerem rápido (`hasActiveRun.ts:12-22`).

Fluxos:

1. Colunas: disparar um card e ver "Rodando"/"Rodando em <runner>" com robô; deixar um card em "Sua vez"
   (pergunta do executor fake ou aprovação) e outro em "Falhou" com pessoa; um card "Parado" sem ícone.
   Separar os dois grupos só pelo ícone.
2. Espera da IA: com executor `local` e nenhum runner ligado, o card fica em "Esperando runner"/"Na fila"
   com robô e sem relógio.
3. Truncamento: runner com nome longo (registrar um runner com nome de 40+ caracteres, ou ajustar o
   `runnerName` do run no emulador) em coluna estreita e em 375 px. O ícone não encolhe, o texto trunca com
   reticências e o selo não estoura o card.
4. Rascunhos: "Escrevendo" com robô; "Aguardando você", "Spec pronta" e "Falhou" com pessoa, na coluna, no
   modo lista e no detalhe do rascunho.
5. Detalhe do card e tabela de progresso do ciclo: mesmo ícone do selo nas duas telas.
6. Ciclo: criar ciclo com três specs e `concurrency: 1`. A primeira mostra "Ciclo", as outras "Ciclo · na
   fila" desde a criação. Cada uma vira "Ciclo" quando começa. Criar um segundo ciclo enquanto o primeiro
   roda: as specs dele mostram "Ciclo · na fila". Parar um ciclo: o selo de pendente some.
7. Link: clicar no selo de ciclo (os dois textos) abre `/boards/<id>/cycles/<cycleId>`; arrastar o card
   pelo selo não navega.
8. Disparo manual: arrastar uma spec "Ciclo · na fila" para a primeira etapa (e pelo menu "⋯" no celular).
   O diálogo mostra o aviso; confirmar dispara a etapa. No detalhe do card, "Rodar de novo" de um card
   pendente também mostra o aviso.

Combinações: tema claro e escuro em cada tela; 375 px e desktop; papel `viewer` (vê selos e ícones, não
dispara). Contraste do ícone segue a cor do texto do selo, então medir o contraste do selo `neutral` e
`info` com ícone no escuro.

Nada exige infra externa.

### 10. Critérios de aceite

# Critérios de Aceite (Checklist)

- [ ] **Robô nos estados em que a IA age**
  Os selos "Rodando", "Rodando em <runner>", "Na fila", "Esperando runner" e "Nova tentativa em…" mostram o
  ícone de robô nas colunas, no modo lista e no detalhe do card. Nos três estados de espera, o robô ocupa o
  lugar do relógio e nenhum relógio sobra no selo. Cor, ponto pulsante e texto continuam iguais aos de antes.

- [ ] **Pessoa nos estados em que a vez é sua**
  "Sua vez" e "Falhou" no board mostram o ícone de pessoa, em qualquer motivo de "Sua vez" (responder,
  rodar de novo, aprovar, fazer o merge). O "Falhou" que vem de um card com pergunta pendente continua como
  "Sua vez", com pessoa.

- [ ] **Sem ícone onde ninguém tem a vez**
  "Parado" não leva ícone, nem no `CardStateBadge` da tabela de progresso. Cards em Concluído continuam sem
  selo de vez, e "Entregue no repositório" continua sem ícone.

- [ ] **Ícone nos Rascunhos**
  "Escrevendo" mostra robô; "Aguardando você", "Spec pronta" e "Falhou" mostram pessoa; "Parado" fica sem
  ícone. Vale na coluna Rascunhos, na linha do modo lista e no detalhe do rascunho, e o ponto de cada um
  continua como estava (inclusive o ponto em "Parado" no detalhe).

- [ ] **Tabela de progresso do ciclo**
  As células de estado da tabela mostram o mesmo ícone do selo: robô em "Na fila"/"Rodando", pessoa em
  "Aguardando você"/"Falhou". As células "pronta", "pendente" e de PR não mudam.

- [ ] **Ícone invisível para leitor de tela**
  Todo ícone de vez tem `aria-hidden`. O nome acessível do selo é o mesmo texto de antes, sem "robô" ou
  "pessoa" a mais.

- [ ] **Selo "Ciclo · na fila" desde a criação do ciclo**
  Num ciclo de três specs com `concurrency: 1`, a primeira mostra "Ciclo" e as outras duas "Ciclo · na
  fila" logo depois de criar o ciclo e voltar ao board. Um segundo ciclo criado enquanto o primeiro roda
  (status `queued`) também marca as specs dele com "Ciclo · na fila".

- [ ] **Troca e saída do selo de pendente**
  Quando um item começa, o card passa a "Ciclo" em até um ciclo de polling (15 s fora do emulador). Item
  pulado, ciclo parado por uma pessoa ou ciclo parado por falha com `onFailure: stop` tira o selo de
  pendente. Ciclo terminado não deixa selo em nenhum card.

- [ ] **Selo de ciclo leva à página do ciclo**
  "Ciclo" e "Ciclo · na fila" são links para `/boards/<id>/cycles/<cycleId>`, com foco visível no teclado.
  Arrastar o card começando pelo selo não abre o link, e o selo aparece tanto no kanban quanto no modo
  lista.

- [ ] **Falha ao ler os ciclos não derruba o board**
  Se `GET /boards/<id>/cycles` falhar, o board carrega normalmente, sem mensagem de erro, só sem o selo de
  pendente e sem o aviso no diálogo. O selo "Ciclo" de cards com `cycleId` continua aparecendo.

- [ ] **Aviso ao disparar card pendente de ciclo**
  Arrastar ou mover pelo menu uma spec "Ciclo · na fila" para uma etapa abre o diálogo com o aviso de que a
  spec está na fila de um ciclo e que rodar agora a tira do fluxo dele. Confirmar dispara a etapa como
  hoje; cancelar devolve o card. O mesmo aviso aparece em "Rodar de novo" e "Aprovar e seguir" de um card
  ainda pendente, inclusive no detalhe do card.

- [ ] **Sem aviso fora do caso pendente**
  Card que o ciclo já roda ("Ciclo"), card de ciclo parado ou terminado e card sem ciclo abrem o diálogo
  sem o aviso. A API aceita o disparo em todos os casos, sem `error.code` novo.

- [ ] **Truncamento com runner de nome longo**
  Em coluna estreita e em 375 px, "Rodando em <runner longo>" trunca com reticências sem empurrar o card
  para fora da coluna, e o robô mantém o tamanho.

- [ ] **Tema claro, escuro e celular**
  Ícones e selos de ciclo legíveis nos dois temas, com a cor do texto do selo. No celular, os selos quebram
  linha sem sobrepor o título nem o menu "⋯".

- [ ] **Papel viewer**
  Quem só vê o board enxerga ícones e selos de ciclo, consegue seguir o link do ciclo e não tem como
  disparar, como hoje.

## Etapa 2: blueprint técnico

### Arquivos

```
apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/
  (components)/
    turnActor.ts           novo   TurnActor e as três funções de tabela
    TurnActorIcon.tsx      novo   BotIcon | UserIcon | null, aria-hidden
    cardCycleMark.ts       novo   pendingCycleBySlug, cardCycleMark, CardCycleLink
    CycleBadge.tsx         novo   sai de BoardCardItem; link para o ciclo
    CardTurnBadge.tsx      muda   ícone por status; sai ClockIcon
    CardStateBadge.tsx     muda   ícone por estado
    DraftCardControls.tsx  muda   ícone no selo
    SpecDraftDetail.tsx    muda   ícone no selo
    BoardListView.tsx      muda   ícone no selo de rascunho; CycleBadge em RowBadges; prop cycleLinkOf
    BoardColumns.tsx       muda   repassa cycleLinkOf a ColumnCard → BoardCardItem
    BoardCardItem.tsx      muda   prop cycleLink; usa CycleBadge
    TriggerStageDialog.tsx muda   prop cycles; aviso de ciclo
    useStageRunDialogs.tsx muda   lê ciclos e repassa ao diálogo
  (pages)/[id]/BoardClient.tsx  muda   useListBoardCycles + cycleLinkOf
packages/internationalization/translations/apps/app/pages/common/boards.ts   2 chaves
docs/design/README.md   uma frase no padrão "Card no quadro"
```

### Código novo

```ts
// turnActor.ts
import type { CardState, SpecDraftStatus } from "@repo/kanban-contract";
import type { CardTurnStatus } from "./cardTurnStatus";

export type TurnActor = "agent" | "person" | null;

const OF_TURN: Record<CardTurnStatus["kind"], TurnActor> = {
    running: "agent",
    retry: "agent",
    queued: "agent",
    waiting_runner: "agent",
    your_turn: "person",
    failed: "person",
    none: null,
};
const OF_STATE: Record<CardState, TurnActor> = {
    idle: null,
    queued: "agent",
    running: "agent",
    waiting_input: "person",
    failed: "person",
};
const OF_DRAFT: Record<SpecDraftStatus, TurnActor> = {
    writing: "agent",
    waiting: "person",
    ready: "person",
    failed: "person",
    idle: null,
};

export const cardTurnActor = (kind: CardTurnStatus["kind"]) => OF_TURN[kind];
export const cardStateActor = (state: CardState) => OF_STATE[state];
export const draftTurnActor = (status: SpecDraftStatus) => OF_DRAFT[status];
```

```tsx
// TurnActorIcon.tsx
import { BotIcon, UserIcon } from "lucide-react";
import type { TurnActor } from "./turnActor";

export function TurnActorIcon({ actor }: { actor: TurnActor }) {
    if (actor === null) {
        return null;
    }
    const Icon = actor === "agent" ? BotIcon : UserIcon;
    return <Icon aria-hidden className="shrink-0" data-turn-actor={actor} />;
}
```

```ts
// cardCycleMark.ts
import { isCycleActive } from "@repo/kanban-contract";
import type { CardDTO, CycleDTO } from "@repo/sdk/src/types";

export type CardCycleMark = { cycleId: string; pending: boolean };
export type CardCycleLink = { href: string; pending: boolean };

export function pendingCycleBySlug(
    cycles: readonly Pick<CycleDTO, "id" | "status" | "items">[]
): ReadonlyMap<string, string> {
    const pending = new Map<string, string>();
    for (const cycle of cycles) {
        if (!isCycleActive(cycle.status)) continue;
        for (const item of cycle.items) {
            if (item.status === "pending") pending.set(item.slug, cycle.id);
        }
    }
    return pending;
}

export function cardCycleMark(
    card: Pick<CardDTO, "slug" | "cycleId">,
    pendingBySlug: ReadonlyMap<string, string>
): CardCycleMark | null {
    if (card.cycleId !== null) return { cycleId: card.cycleId, pending: false };
    const cycleId = pendingBySlug.get(card.slug);
    return cycleId === undefined ? null : { cycleId, pending: true };
}
```

```tsx
// CycleBadge.tsx
export function CycleBadge({ link, boardsDictionary }: {
    link: CardCycleLink | null;
    boardsDictionary: BoardsDictionary;
}) {
    if (link === null) return null;
    const cardCopy = boardsDictionary.board.card;
    return (
        <Badge asChild className="self-start hover:bg-accent hover:text-foreground" variant="neutral">
            <Link data-cycle-badge={link.pending ? "pending" : "running"} draggable={false} href={link.href}>
                {link.pending ? cardCopy.cycleBadgePending : cardCopy.cycleBadge}
            </Link>
        </Badge>
    );
}
```

### Pseudo-diffs

```diff
 // CardTurnBadge.tsx
-import { ClockIcon } from "lucide-react";
+import { TurnActorIcon } from "./TurnActorIcon";
+import { cardTurnActor } from "./turnActor";
 ...
         case "running":
             return (
                 <Badge {...dataAttributes} className="max-w-full" dot pulse variant="info">
+                    <TurnActorIcon actor={cardTurnActor(status.kind)} />
                     <span className="truncate">…</span>
                 </Badge>
             );
         case "retry":
         case "queued":
         case "waiting_runner":
             return (
                 <Badge {...dataAttributes} variant="neutral">
-                    <ClockIcon aria-hidden />
+                    <TurnActorIcon actor={cardTurnActor(status.kind)} />
                     <span suppressHydrationWarning>…</span>
                 </Badge>
             );
         case "your_turn":
             return (
                 <Badge {...dataAttributes} className="font-semibold" dot variant="warning">
+                    <TurnActorIcon actor={cardTurnActor(status.kind)} />
                     {cardCopy.turn.yourTurn}
                 </Badge>
             );
```

```diff
 // CardStateBadge.tsx
         <Badge data-card-state={state} dot={state !== "idle"} pulse={state === "running"} variant={VARIANT_OF[state]}>
+            <TurnActorIcon actor={cardStateActor(state)} />
             {boardsDictionary.board.card.states[state]}
         </Badge>
```

```diff
 // DraftCardControls.tsx, BoardListView.tsx (RowBadges), SpecDraftDetail.tsx
 <Badge … variant={badge.variant}>
+    <TurnActorIcon actor={draftTurnActor(status)} />
     {badge.label}
 </Badge>
```

```diff
 // BoardCardItem.tsx
-/** The card runs inside a cycle, which decides for it until it leaves. */
-function CycleBadge(...) { ... }
+import { CycleBadge } from "./CycleBadge";
+import type { CardCycleLink } from "./cardCycleMark";
 type BoardCardItemProps = {
     ...
+    /** The cycle that runs the card or holds it in its queue. */
+    cycleLink?: CardCycleLink | null;
 };
 ...
-            <CycleBadge boardsDictionary={boardsDictionary} card={card} />
+            <CycleBadge boardsDictionary={boardsDictionary} link={cycleLink ?? null} />
```

```diff
 // BoardColumns.tsx
 type BoardColumnsProps = {
     ...
+    cycleLinkOf?: (card: CardDTO) => CardCycleLink | null;
 };
 // ColumnCard recebe cycleLink e repassa ao BoardCardItem
+                cycleLink={cycleLink}
```

```diff
 // BoardListView.tsx
 type BoardListViewProps = {
     ...
+    cycleLinkOf?: (card: CardDTO) => CardCycleLink | null;
 };
 // ListSection → SectionBody → ListCardRow → RowBadges
             {card.lane === "done" ? null : <CardTurnBadge … />}
+            <CycleBadge boardsDictionary={boardsDictionary} link={cycleLink} />
             {card.orphan ? … : null}
```

```diff
 // BoardClient.tsx
+import { useListBoardCycles } from "../../(hooks)/useListBoardCycles";
+import { cardCycleMark, pendingCycleBySlug } from "../../(components)/cardCycleMark";
 ...
+    const { data: cycles } = useListBoardCycles(id);
+    const pendingCycles = useMemo(() => pendingCycleBySlug(cycles), [cycles]);
+    const cycleLinkOf = (card: CardDTO) => {
+        const mark = cardCycleMark(card, pendingCycles);
+        return mark
+            ? { href: routes.boards.cycle(id, mark.cycleId).url, pending: mark.pending }
+            : null;
+    };
 // BoardScreen recebe cycleLinkOf e repassa a BoardListView e BoardColumns
```

```diff
 // useStageRunDialogs.tsx
+import { useListBoardCycles } from "../(hooks)/useListBoardCycles";
 ...
     const { triggerMutation, stopMutation } = useBoardCardCrud(boardId);
+    const { data: cycles } = useListBoardCycles(boardId);
 ...
             <TriggerStageDialog
                 board={board}
                 boardsDictionary={boardsDictionary}
                 cards={cards}
+                cycles={cycles}
```

```diff
 // TriggerStageDialog.tsx
 type TriggerStageDialogProps = {
     ...
+    /** The board's cycles, to warn when the card waits in the queue of one. */
+    cycles?: readonly CycleDTO[];
 };
 ...
+    const pendingInCycle =
+        request !== null &&
+        cardCycleMark(request.card, pendingCycleBySlug(cycles ?? []))?.pending === true;
 ...
                 {request && isColumnFull(request, wipLimit, cards) ? (…) : null}
+                {pendingInCycle ? (
+                    <p className="text-pretty rounded-md border border-warning/30 bg-warning/10 px-3 py-2 text-sm">
+                        {triggerCopy.cyclePending}
+                    </p>
+                ) : null}
```

```diff
 // docs/design/README.md, item "Card no quadro"
-  Rodar de novo; plano pronto, com Aprovar e seguir; volta de retrabalho; selo do ciclo. Nenhum card mostra
-  valor ou custo.
+  Rodar de novo; plano pronto, com Aprovar e seguir; volta de retrabalho; selo do ciclo ("Ciclo" ou "Ciclo ·
+  na fila"). O selo de estado leva um robô quando a vez é da IA e uma pessoa quando é sua. Nenhum card
+  mostra valor ou custo.
```

### Ordem de implementação e commit

Não há SDK nem API. A ordem fica:

1. `feat(app)`: `turnActor.ts`, `TurnActorIcon.tsx` e o ícone em `CardTurnBadge`, `CardStateBadge` e nos três
   selos de rascunho, com `turnActor.test.ts`, `cardTurnBadge.test.tsx` e a extensão de
   `draftCardControls.test.tsx`.
2. `feat(app)`: `cardCycleMark.ts`, `CycleBadge.tsx`, `useListBoardCycles` no `BoardClient` e a prop nas
   colunas e na lista, com `cardCycleMark.test.ts`, o teste do selo e a extensão de `boardListView.test.tsx`.
3. `feat(app)`: aviso no `TriggerStageDialog` e ciclos no `useStageRunDialogs`, com a extensão de
   `triggerStageDialog.test.tsx`.
4. `feat(internationalization)`: `cycleBadgePending` e `trigger.cyclePending`.
5. `docs(design)`: a frase no README de design.
6. `docs(features)`: `melhorar-os-elementos-visuais-no`.

As chaves de i18n precisam existir para o `typecheck` do app passar. Se o revisor preferir cada commit
verde isolado, o commit 4 sobe antes do 2, como já foi feito em outras features.

### Env e config

Nenhuma.

## Decisões tomadas sem você

1. Forma de levar "pendente num ciclo ativo" ao card: (a), derivar no cliente a partir de
   `useListBoardCycles`, sem mudança de API (regra: menor impacto). Motivo na seção 5.1: a fonte é o
   documento do ciclo, não há estado para limpar e o polling já existe. Risco de custo registrado com
   gatilho (mais de 50 ciclos guardados num board).
2. Ícones: `BotIcon` e `UserIcon` do `lucide-react` já instalado (regra: padrão do repo; `UserIcon` já
   representa a pessoa no menu de perfil).
3. Onde mora o ícone: tabelas puras em `turnActor.ts` (testáveis e exaustivas pelo tipo) e um
   `TurnActorIcon`, em vez de espalhar o ícone pelo mapeamento de variante de cada selo (regra: padrão do
   repo, igual a `VARIANT_OF`).
4. `CardStateBadge` ganha o ícone por estado, o que cobre "Falhou", "Parado" e a tabela de progresso de uma
   vez (regra: corrigir no componente compartilhado).
5. Sem componente `DraftStatusBadge`: os três pontos ganham uma linha cada, porque diferem em ponto e pulso
   e a spec pede para manter isso (regra: menor impacto).
6. Ordem dentro do selo: ponto, ícone, texto (regra: menor impacto; o ponto e a cor ficam onde estão).
7. `card.cycleId` vence a marca de pendente: se o card já roda no ciclo, o selo é "Ciclo" mesmo que a lista
   de ciclos ainda não tenha atualizado (regra: spec, "o card que o ciclo já está rodando continua com o
   selo Ciclo").
8. O aviso no diálogo vale para `drag`, `rerun` e `approve`, no board e no detalhe do card, porque o card
   pendente pode chegar a qualquer um deles (regra: spec, "disparar à mão").
9. `useStageRunDialogs` lê os ciclos ele mesmo, para o board e o detalhe do card ganharem o aviso sem mudar
   os chamadores (regra: menor impacto).
10. Texto do aviso: "Esta spec está na fila de um ciclo. Rodar agora tira ela do fluxo do ciclo: quando
    chegar a vez dela, o ciclo dispara a primeira etapa de novo ou conta a spec como falha." Descreve as duas
    consequências que a spec lista no problema. Sem link no aviso, já que o selo do card leva ao ciclo
    (regra: spec + menor impacto). É texto visível; ajuste de redação cabe no `/review`.
11. Selo de ciclo sem ícone e ausente no detalhe do card, porque a spec só pede ícone no selo de status e o
    selo de ciclo nas colunas e no modo lista (regra: spec).
12. Erro na lista de ciclos não aparece na tela; o board só fica sem o selo de pendente (regra: modo
    degradado, `cycle-policy.md` §3).
13. `NewCycleClient.tsx:144-155` continua com a própria derivação de slugs ocupados, sem migrar para
    `cardCycleMark` (regra: mudanças mínimas).

## Riscos

- Leituras do Firestore: a lista de ciclos lê o histórico inteiro do board a cada 15 s enquanto há ciclo
  ativo, por aba (board e detalhe do card). Gatilho e correção na seção 5.1.
- Janela de até 15 s em que card e ciclo discordam quando um item começa (seção 5.5). Com `cycleId` no
  card, "Ciclo" aparece certo; sem ele, o card pode ficar sem selo ou ainda "na fila" por um polling.
- Ciclo criado em outra aba ou dispositivo só aparece no board quando a lista de ciclos é relida: com
  nenhum ciclo ativo antes, ela não faz polling nem relê no foco (`cycleRefetch.ts:23-26`). É o mesmo
  comportamento da lista de cards e da tela de ciclos.
- Card estreito: o robô tira 16 px (12 px do ícone e 4 px de `gap`) do nome do runner em "Rodando em
  <runner>". O texto já trunca (`CardTurnBadge.tsx:62`); o `/test` mede.
- O aviso não impede o efeito colateral descrito na spec (item que falha com `CARD_RUN_ACTIVE` ou roda a
  primeira etapa de novo). Foi a escolha da spec; tirar a spec do ciclo fica para a fatia 2 da
  `cycle-runs`.
- Contende com quem mexer em `BoardCardItem.tsx`, `CardTurnBadge.tsx`, `draftCardStatus.ts` (aqui só
  importado, não alterado) e `TriggerStageDialog.tsx`, como a spec lista em `contends_on`.

## Perguntas em aberto

Nenhuma.
