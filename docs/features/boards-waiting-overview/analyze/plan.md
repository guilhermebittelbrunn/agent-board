# Plano: Meus boards mostra o que espera você em cada board

- Spec: [`specs/features/boards-waiting-overview.md`](../../../../specs/features/boards-waiting-overview.md) (aprovada no board; o `status: proposed` do arquivo vale como `approved`).
- Branch: `feat/boards-waiting-overview` (já em uso).
- Execução: modo board dentro de um ciclo, sem perguntas. As decisões estão na seção 11.

## 1. Contexto

Cada cartão da tela Meus boards passa a mostrar até três números: cards esperando resposta, cards com falha e cards parados em Aguardando PR. A contagem é lida quando a página abre e quando a pessoa volta para a aba. Hoje o cartão mostra nome, repositório, papel, número de etapas e o commit de onde o `board.yml` foi lido (`BoardCard.tsx:25-54`), e nada sobre o trabalho parado.

### 1.1 Corte de MVP (da spec, sem mudança)

- Até três contagens no cartão: esperando resposta, com falha, em Aguardando PR. Zero não aparece; board sem nada parado fica igual a hoje.
- Clicar no cartão ou numa contagem abre o board.
- Uma chamada à API devolve as contagens de todos os boards da pessoa, sob `requireSessionApi`, só para boards em que ela é membro, com `count()` do Firestore.
- Leitura ao abrir a página e ao voltar para a aba, sem polling.
- Texto acessível de cada contagem vindo do dicionário, com singular e plural.

Fica fora, como a spec decidiu: página "Esperando você" com a lista de cards, abrir o board já filtrado, contar só o que a pessoa disparou, specs `proposed` esperando aprovação e decisões de ciclo, total somado no título da página.

### 1.2 Apps impactados

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Nenhum. Estados (`cardState.ts:7-13`) e `findPullRequestStage` (`boardConfig.ts:322-326`) já existem. |
| `packages/sdk` | `BoardWaitingDTO` e `board.listWaiting()`. |
| `apps/api` | `GET /boards/waiting`, `listWaitingOf` em `(shared)/lib/board-waiting.ts`, `cardRepository.countWaiting`. |
| `apps/app` | Hook `useListBoardsWaiting`, componente `BoardWaitingCounts`, `BoardCard` e `BoardsListClient` passam a usá-los. |
| `packages/internationalization` | Bloco `list.waiting` em `boards.ts`. Nenhum `apiErrors` novo. |
| Infra/env | Nenhuma. Sem índice composto (seção 2.2). |

### 1.3 Papel e acesso

A rota é da pessoa, não de um board: `requireSessionApi` (`apps/api/app/(guards)/session.ts:37-70`). O papel efetivo entra como filtro: só boards em que a pessoa tem membro ativo **e** cujo papel efetivo gravado na última checagem não é `null`. Detalhes e custo na seção 6.

## 2. Dados (Firestore)

### 2.1 Onde estão os cards

Coleção raiz `card` (`card.mapper.ts:53`, `CARD_TABLE = "card"`), id `${boardId}__${slug}` (`card.mapper.ts:89-90`). Campos usados:

| Campo | Valores | Fonte |
|-------|---------|-------|
| `boardId` | id do board | `card.mapper.ts:96` |
| `deletedAt` | `null` em card vivo | `card.repository.ts:145-152` usa `deletedAt == null` |
| `lane` | `drafts`, `tasks`, `stage`, `done`, `discarded` | `boardLanes.ts:4-10` |
| `stageKey` | chave da etapa ou `null` | `card.mapper.ts:109` |
| `state` | `idle`, `queued`, `running`, `waiting_input`, `failed` | `cardState.ts:7-13` |

"Aguardando PR" é a etapa com `pullRequest` no `board.yml` (`.kanban/board.yml:49-70`, chave `pr`). O nome da coluna vem de `stage.column` e muda de repositório para repositório; o código acha a etapa com `findPullRequestStage(config)` (`boardConfig.ts:322-326`). Um card que terminou o comando dessa etapa fica nela com `state: "idle"` esperando o merge (`cardState.ts:166-168`).

Mover um card para Tarefas ou Concluído grava `stageKey: null` e `state: "idle"` (`card.repository.ts:403-407`), e o descarte final também volta para `idle` (`cardState.ts:96-107`). Então `waiting_input` e `failed` só aparecem em card que está numa etapa ou num rascunho (`specAuthoring.ts:88-105` trata `failed` e `waiting_input` no rascunho).

### 2.2 Consultas

Três contagens por board, todas só com igualdade:

| Contagem | Filtros |
|----------|---------|
| `waitingInput` | `boardId == b`, `deletedAt == null`, `state == "waiting_input"` |
| `failed` | `boardId == b`, `deletedAt == null`, `state == "failed"` |
| `awaitingPullRequest` | `boardId == b`, `deletedAt == null`, `lane == "stage"`, `stageKey == <etapa da PR>`, `state == "idle"` |

Board sem etapa de PR pula a terceira consulta e devolve 0.

**Índice composto: não precisa.** Consulta só com igualdade é servida pela junção dos índices de campo único, que o Firestore cria sozinho. O repositório já depende disso em produção: `listByBoard` (`boardId` + `deletedAt`, `card.repository.ts:145-155`) e `listByStage` ("Two equalities, served without a composite index", `card.repository.ts:156-173`). Nenhum dos campos tem índice desligado em `fieldOverrides` (`firestore.indexes.json`, só `expiresAt` e `runSession.events`). `firestore.indexes.json` não muda. O emulador não cobra índice, então essa afirmação só se confirma em produção (risco R2).

`count()` já tem helper no repositório base: `countQuery` (`base.repository.ts:135-142`).

### 2.3 Regra de não duplicidade

Os três baldes são disjuntos pelo estado: um card tem um `state` só, e o balde da PR exige `idle`. A precedência resultante:

1. `waiting_input` conta em esperando resposta, inclusive na etapa da PR (checks que continuam falhando depois das correções automáticas escalam para `waiting_input`, `pull-request-checks.ts:109`).
2. `failed` conta em falha, inclusive na etapa da PR.
3. Parado (`idle`) na etapa da PR conta em Aguardando PR.
4. Na etapa da PR com `queued` ou `running` (o `/observe`, o `/mediate`, o `/fix-checks` ou o `/resolve-conflicts` rodando) não conta: o agente está trabalhando, não esperando a pessoa.

Card em Aguardando PR com `failed` conta só em falha. É o que o próprio card mostra dentro do board: `cardTurnStatus` devolve `failed` antes de chegar em "PR aberta" (`cardTurnStatus.ts:90-97`), e falha pede ação (rodar de novo, corrigir), o que é mais urgente que um merge.

### 2.4 Dados existentes

Nada a migrar. Cards antigos já têm `boardId`, `deletedAt`, `lane`, `stageKey` e `state`.

## 3. Contrato `@repo/sdk`

- Tipo novo `BoardWaitingDTO` em `packages/sdk/src/types/board/member.ts`, ao lado de `BoardViewDTO` (`member.ts:21-26`), que é o que a tela Meus boards consome. O barril `types/board/index.ts` já reexporta o arquivo.
- Action nova `listWaiting()` em `BoardActions` (`packages/sdk/src/actions/board/action.ts`), junto do `list()` (`:21-28`). Não precisa registrar nada novo no `Client`: o recurso `board` já existe.
- Nada quebra: tipo e método novos.
- Nada em `@repo/kanban-contract`. A spec diz "Nenhum" para o contrato; a regra dos baldes vive nas consultas do repositório (seção 2.3) e não tem outro consumidor.

## 4. API

### 4.1 Rota

`GET /boards/waiting` em `apps/api/app/(routes)/boards/waiting/route.ts`, sob `requireSessionApi`. A pasta estática ganha da dinâmica `[id]`, como já acontece com `boards/repositories` e `boards/preview`. Não há colisão possível com id de board: o id é `owner--repo` (`board-import.ts:67-69`).

Rota separada em vez de campo novo na listagem:

- `GET /boards` faz `claimPendingFor`, lê membros, boards por id, boards do dono e o executor (`board-list.ts:25-67`). Reler tudo isso a cada volta para a aba só para atualizar números gastaria leitura à toa.
- A listagem é pré-carregada no servidor (`(home)/page.tsx:17-24`). Com as contagens dentro dela, a página só renderizaria depois das três contagens de cada board. Separadas, os cartões aparecem e as contagens chegam depois, com o estado de carregando que a spec pede.

### 4.2 Validação

N/A: GET sem corpo nem parâmetro.

### 4.3 Persistência

- `cardRepository.countWaiting(boardId, pullRequestStageKey)`: as três contagens da seção 2.2 em paralelo, com `this.countQuery`.
- `listWaitingOf(profile)` em `apps/api/(shared)/lib/board-waiting.ts`:
  1. sem `profile.github` → `[]` sem ler nada;
  2. `boardMemberRepository.listActiveByGithubId(github.id)` (`board-member.repository.ts:167-174`);
  3. fica só com membro de `effectiveRole !== null` (derivado de `role` + `githubRole` no mapper, `board-member.mapper.ts:121-126` e `:152`);
  4. `boardRepository.listByIds(ids)` (`board.repository.ts:147-162`), que já descarta board apagado;
  5. `mapWithConcurrency(boards, 5, …)` (`map-with-concurrency.ts`) chamando `countWaiting` com `findPullRequestStage(board.config)?.key ?? null`.
- Board antigo sem documento de membro (dono de antes dos membros existirem) não aparece: na listagem ele recebe `UNCHECKED_OWNER`, com `effectiveRole: null` (`board-list.ts:13-18`). O primeiro acesso ao board cria o membro (`board-access.ts:93-95`) e as contagens passam a aparecer.

### 4.4 Erros

Nenhum código novo. Os possíveis já existem e já estão em `apiErrors`:

| `error.code` | Status | Quando |
|--------------|--------|--------|
| `AUTH_INVALID_TOKEN` | 401 | sem sessão (`session.ts:44-48`) |
| `AUTH_PROFILE_NOT_FOUND` | 403 | sessão sem perfil (`session.ts:53-58`) |
| `FIRESTORE_QUOTA_EXCEEDED` | 503 | cota esgotada (`withFirestoreQuota`, `session.ts:40`) |

## 5. Front-end

### 5.1 Rota e renderização

Mesma página, `boards/(pages)/(home)/`. Sem pré-carga das contagens no servidor (seção 4.1). `BoardsListClient` já é client component; `BoardWaitingCounts` não tem estado nem efeito e não precisa de `"use client"` próprio.

### 5.2 Dados

- `queryKeys.boards.waiting()` em `apps/app/shared/lib/queryKeys.ts`, abaixo de `boards.all` (`:16-18`), para que invalidar `boards.all` também releia as contagens.
- `useListBoardsWaiting` + `fetchBoardsWaiting` em `boards/(hooks)/useListBoardsWaiting.tsx`, no molde de `useListBoards.tsx`, com `useAuthorizedQuery`.
- Opções da query: `staleTime: 0` e `refetchOnWindowFocus: true`. O padrão global é `staleTime: 60_000` e `refetchOnWindowFocus: false` (`QueryProvider.tsx:12`, `:28`). Com `staleTime: 0`, voltar para a página depois de responder uma pergunta no board relê as contagens na montagem, e não 60 s depois. O "foco" do React Query aqui é o `createActivityFocusListener` (`activityFocus.ts`, ligado em `QueryProvider.tsx:41`): conta como volta a aba ficar visível, a janela ganhar foco e a pessoa voltar depois de 5 min parada. Sem `refetchInterval`.

### 5.3 Tela

`Tela Meus boards · o board e o que espera a pessoa nele · estados: carregando, vazio, erro, cheio`

- **Carregando** (primeira leitura): um `Skeleton` de `h-5 w-28 rounded-full`, `aria-hidden`, no lugar das contagens, só nos boards com `access.effectiveRole !== null` (os outros nunca recebem número, então não piscam). Nas releituras seguintes os números antigos ficam na tela.
- **Vazio** (todas as contagens 0 ou board ausente da resposta): nada é renderizado; o cartão fica como hoje.
- **Erro**: os cartões ficam como hoje, sem contagem e sem mensagem. A listagem continua funcionando. Cota esgotada já leva para `/unavailable` pelo gancho do SDK.
- **Cheio**: uma linha de selos entre o cabeçalho e o rodapé do cartão.

Selos, reaproveitando `Badge` do `@repo/design-system` e as variantes que o desenho de Meus boards já usa (`docs/design/screens/Boards.dc.html:69-71`, `docs/design/screenshots/Boards.png`):

| Balde | Variante | Ícone | Texto visível | Texto acessível |
|-------|----------|-------|---------------|-----------------|
| esperando resposta | `warning`, `dot` | nenhum | "2 aguardando você" | "2 cards esperando resposta" / "1 card esperando resposta" |
| com falha | `destructive` | nenhum | "1 com falha" | "1 card com falha" / "3 cards com falha" |
| Aguardando PR | `neutral` | `GitPullRequestIcon` (`aria-hidden`), como o selo "PR aberta" (`CardTurnBadge.tsx:124-130`) | "1 em Aguardando PR" | "1 card em Aguardando PR" / "2 cards em Aguardando PR" |

O nome da coluna vem de `findPullRequestStage(board.config)?.column`. Sem etapa de PR, o terceiro selo não existe.

Acessibilidade: o texto visível vai num `span aria-hidden` e o texto completo num `span className="sr-only"`. `aria-label` em `span` sem papel é ignorado por parte dos leitores de tela, e o cartão inteiro é um `Link` (`BoardCard.tsx:18-21`), cujo nome acessível é o texto de dentro. Os selos ficam dentro do link: clicar num selo abre o board, como pede a spec, sem link aninhado.

Direção visual: nenhuma tela nova, nenhuma troca de paleta, fonte ou acento; tudo sai dos tokens que o `Badge` já usa (`badge.tsx:9-22`). Não houve consulta de referência da Uizze; a referência é o desenho `Boards` do repositório. Sem motion novo: os selos entram sem animação, como os de hoje.

### 5.4 i18n

Bloco novo `list.waiting` em `packages/internationalization/translations/apps/app/pages/common/boards.ts` (o bloco `list` fica em `:17-25`). Plural no padrão do arquivo, com a chave `…One` ao lado (`specsCount` / `specsCountOne`, `:639-640`). Árvore na seção 10.6.

## 6. Autorização e segurança

- **Quem é membro**: `listActiveByGithubId` traz só membros `active` da conta do GitHub da pessoa. Membro removido some porque a remoção apaga o documento (`board-member.repository.ts:244`).
- **Papel efetivo**: vem da última checagem gravada no membro, a mesma que a listagem já usa ("The access comes from the last stored check, without asking GitHub", `board-list.ts:20-24`). Quem perdeu o repositório e abriu o board depois disso tem `githubRole: "none"` gravado (`board-access.ts:128-140` e `:209-220` gravam antes de recusar), `effectiveRole` vira `null` e o board sai das contagens. Membro nunca checado (`githubRole: null`) também fica de fora.
- **Por que não perguntar ao GitHub por board**: seriam N chamadas a `getCollaboratorRole` por visita com o cache frio (o cache de permissão dura 5 min por instância), mais latência e uma dependência do GitHub numa tela que hoje não tem nenhuma. A listagem tomou a mesma decisão. O preço: quem perdeu o repositório e não abriu o board desde então continua vendo números até abrir. Esse mesmo intervalo já existe hoje para o nome e o repositório do board na listagem, e um número de cards parados expõe menos que isso.
- **Escopo**: a resposta só tem boards vindos dos membros da própria pessoa; não há id na entrada, então não há como pedir board alheio.
- Nada de segredo na resposta: só ids e números.

## 7. Testes

| Nível | Arquivo | O que prova |
|-------|---------|-------------|
| Lib com Firestore falso | `apps/api/__tests__/boardWaiting.test.ts` (novo) | Baldes e precedência: `waiting_input` e `failed` na etapa da PR contam só no próprio balde; `idle` na etapa da PR conta em Aguardando PR; `running`/`queued` na etapa da PR não contam; card apagado não conta; `idle` em outra etapa não conta; rascunho `waiting_input` conta. Board sem etapa de PR devolve 0 e faz duas contagens. Membro com `githubRole: "none"` ou `null` fica de fora. Board apagado fica de fora. Perfil sem GitHub devolve `[]` sem nenhuma leitura. Custo: três leituras `card?count` por board com etapa de PR. |
| Apoio de teste | `apps/api/__tests__/fakeFirestore.ts` (editado) | Ganha `count()` na query: `{ get }` que registra `${collection}?count` em `reads` e devolve `{ data: () => ({ count }) }` com os mesmos filtros de `get`. |
| Rota com mocks | `apps/api/__tests__/boardWaitingRoute.test.ts` (novo) | Sem sessão → 401 `AUTH_INVALID_TOKEN`; com sessão → 200 com `{ data }` vindo de `listWaitingOf(ctx.profile)` (lib mockada), no molde de `boardsRoutes.test.ts` (mock de `resolve-api-actor` e `user.repository`). |
| Componente | `apps/app/__tests__/boardWaitingCounts.test.tsx` (novo) | Zero em tudo → nada; contagens → texto visível e texto `sr-only` no singular e no plural; nome da coluna vindo do `config`; sem etapa de PR → sem terceiro selo; `loading` → esqueleto. |
| Hook | `apps/app/__tests__/useListBoardsWaiting.test.tsx` (novo) | Chama `apiClient.board.listWaiting`, guarda em `queryKeys.boards.waiting()` e registra `staleTime: 0` e `refetchOnWindowFocus: true` nas opções da query (lidas do `queryClient.getQueryCache()`). |
| Componente | `apps/app/__tests__/boardsList.test.tsx` (editado) | Passa a mockar `useListBoardsWaiting` (sem isso o teste chamaria o SDK). Caso novo: o `BoardCard` mockado recebe o `waiting` do próprio board, e `waitingLoading` só quando `access.effectiveRole !== null`. |

Nenhum teste de emulador: a consulta não depende de índice composto, e o emulador não cobraria índice de qualquer jeito, então não provaria a afirmação da seção 2.2.

## 8. O que o `/test` vai percorrer

Preparação: `pnpm emulators` + `pnpm seed` + `pnpm dev`, dois boards importados com o cliente falso do GitHub, e os estados dos cards gravados direto no emulador do Firestore (UI do emulador ou REST em `localhost:8080`). O seed não cria board nem card.

| Fluxo | Como produzir | Esperado |
|-------|---------------|----------|
| F1 Um parado em cada board | board A com um card `state: "waiting_input"`; board B com um card `state: "failed"` | A mostra "1 aguardando você", B mostra "1 com falha", sem abrir os boards |
| F2 Contagem some ao voltar | em A, responder a pergunta (ou gravar `state: "queued"` no card) e voltar para Meus boards / para a aba | o selo de A some |
| F3 Board sem nada | board sem card parado | cartão igual a hoje, sem linha de selos |
| F4 Aguardando PR | card na etapa `pr`, `lane: "stage"`, `state: "idle"` | "1 em Aguardando PR" com ícone de PR |
| F5 Não duplica | card na etapa `pr` com `state: "failed"` | só "1 com falha"; nenhum selo de PR por ele |
| F6 Acesso perdido | membro com `githubRole: "none"` gravado | o cartão aparece sem selos |
| F7 Clique | clicar no selo e no cartão | os dois abrem o board |
| F8 Carregando | rede lenta no navegador | esqueleto só no primeiro carregamento, sem pulo na releitura |
| F9 Acessível | nome acessível do link | contém "1 card esperando resposta" (singular) e "2 cards com falha" (plural) |
| F10 Temas e tamanho | light, dark e mobile (390 px) | selos legíveis e quebrando linha dentro do cartão |

Fica 🔒: a consulta em produção sem índice composto (o emulador não cobra índice) e o perfil sem GitHub (o login local é por e-mail no emulador; coberto pelo teste da lib).

## 9. Critérios de aceite

# Critérios de Aceite (Checklist)

- [ ] **Contagens por board na tela Meus boards**
  Com um card em `waiting_input` no board A e um card em `failed` no board B, Meus boards mostra "1 aguardando você" no cartão de A e "1 com falha" no de B, sem abrir nenhum board. As contagens chegam por `GET /boards/waiting`, uma chamada para todos os boards.

- [ ] **Zero não aparece**
  Board sem card parado mostra o cartão exatamente como antes, sem linha de selos e sem espaço vazio. Um balde com 0 some mesmo quando os outros têm número.

- [ ] **Aguardando PR conta o card parado na etapa da PR**
  Card na etapa com `pullRequest` no `board.yml`, `lane: "stage"` e `state: "idle"` conta em "N em <coluna>", onde a coluna é o `column` da etapa (no agent-board, "Aguardando PR"). Card nessa etapa com `queued` ou `running` não conta. Board sem etapa de PR não mostra esse selo.

- [ ] **Um card conta em um balde só**
  Card na etapa da PR com `state: "failed"` conta só em "com falha"; com `waiting_input`, só em "aguardando você". A soma dos três números nunca passa do número de cards parados do board.

- [ ] **Card apagado, movido ou descartado não conta**
  Card com `deletedAt` preenchido não entra em nenhuma contagem. Card movido para Tarefas, Concluído ou Descartados volta a `idle` e sai das contagens.

- [ ] **Só boards em que a pessoa é membro com acesso**
  A resposta traz só boards de membros ativos da pessoa com papel efetivo gravado diferente de `null`. Membro com `githubRole: "none"` (perdeu o repositório) ou nunca checado não recebe número; o cartão aparece sem selos. Membro removido do board some da listagem e das contagens.

- [ ] **Sem sessão, sem dados**
  `GET /boards/waiting` sem token responde 401 com `AUTH_INVALID_TOKEN`; sessão sem perfil responde 403 com `AUTH_PROFILE_NOT_FOUND`. Cota do Firestore esgotada responde 503 com `FIRESTORE_QUOTA_EXCEEDED`, e o app leva para a página de serviço indisponível.

- [ ] **Leitura ao abrir e ao voltar para a aba, sem polling**
  As contagens são lidas na montagem da página e quando a aba volta a ficar visível e com foco. Com a aba aberta e parada, nenhuma requisição a `/boards/waiting` se repete sozinha. Depois de responder a pergunta de um card e voltar para Meus boards, a contagem daquele board some.

- [ ] **Estado de carregando**
  Na primeira leitura, os boards com acesso mostram um esqueleto no lugar dos selos; boards sem acesso não mostram esqueleto. Nas releituras, os números anteriores ficam na tela até chegar a resposta nova.

- [ ] **Erro nas contagens não quebra a tela**
  Se `/boards/waiting` falhar com outro erro, os cartões aparecem como antes, sem selos e sem mensagem, e a listagem segue funcionando.

- [ ] **Clique abre o board**
  Clicar no cartão ou em qualquer selo abre `/boards/<id>`. Não existe link aninhado; o selo faz parte do link do cartão.

- [ ] **Texto acessível com singular e plural**
  Cada selo tem texto para leitor de tela vindo do dicionário: "1 card esperando resposta" e "2 cards esperando resposta", "1 card com falha" e "3 cards com falha", "1 card em Aguardando PR" e "2 cards em Aguardando PR". O texto curto visível fica escondido do leitor de tela para não ler duas vezes.

- [ ] **Tema e tamanho de tela**
  Em light e dark, os selos usam as variantes `warning`, `destructive` e `neutral` com contraste legível. No mobile (390 px), os selos quebram linha dentro do cartão sem estourar a largura.

## 10. Blueprint técnico

### 10.1 Contrato

```ts
// packages/sdk/src/types/board/member.ts
/** Cards stopped on a board right now; a card counts in one of the three at most. */
export type BoardWaitingDTO = {
    boardId: string;
    waitingInput: number;
    failed: number;
    awaitingPullRequest: number;
};
```

```ts
// packages/sdk/src/actions/board/action.ts
async listWaiting(): Promise<BoardWaitingDTO[]> {
    const { data } = await this.client.request<Response<BoardWaitingDTO[]>>({
        url: "/boards/waiting",
        method: "GET",
    });

    return data.data;
}
```

### 10.2 Rota

```ts
// apps/api/app/(routes)/boards/waiting/route.ts
import { listWaitingOf } from "@/(shared)/lib/board-waiting";
import { requireSessionApi } from "@/app/(guards)/session";

export const GET = requireSessionApi(async (_req, ctx) => {
    const data = await listWaitingOf(ctx.profile);
    return Response.json({ data });
});
```

Resposta de exemplo:

```json
{
  "data": [
    { "boardId": "acme--agent-board", "waitingInput": 1, "failed": 0, "awaitingPullRequest": 2 },
    { "boardId": "acme--loja-online", "waitingInput": 0, "failed": 1, "awaitingPullRequest": 0 }
  ]
}
```

| `error.code` | Status |
|--------------|--------|
| `AUTH_INVALID_TOKEN` | 401 |
| `AUTH_PROFILE_NOT_FOUND` | 403 |
| `FIRESTORE_QUOTA_EXCEEDED` | 503 |

### 10.3 Persistência

```ts
// apps/api/(shared)/repositories/card.repository.ts
export type BoardWaitingCounts = Omit<BoardWaitingDTO, "boardId">;

/** Equalities only, so the single-field indexes serve every count without a composite index. */
async countWaiting(
    boardId: string,
    pullRequestStageKey: string | null
): Promise<BoardWaitingCounts> {
    const live = this.db
        .collection(this.table)
        .where("boardId", "==", boardId)
        .where("deletedAt", "==", null);
    const [waitingInput, failed, awaitingPullRequest] = await Promise.all([
        this.countQuery(live.where("state", "==", "waiting_input")),
        this.countQuery(live.where("state", "==", "failed")),
        pullRequestStageKey === null
            ? 0
            : this.countQuery(
                  live
                      .where("lane", "==", "stage")
                      .where("stageKey", "==", pullRequestStageKey)
                      .where("state", "==", "idle")
              ),
    ]);
    return { waitingInput, failed, awaitingPullRequest };
}
```

```ts
// apps/api/(shared)/lib/board-waiting.ts
import { findPullRequestStage } from "@repo/kanban-contract";
import type { BoardWaitingDTO, UserDTO } from "@repo/sdk/src/types";
import { boardRepository } from "@/(shared)/repositories/board.repository";
import { boardMemberRepository } from "@/(shared)/repositories/board-member.repository";
import { cardRepository } from "@/(shared)/repositories/card.repository";
import { mapWithConcurrency } from "./map-with-concurrency";

const COUNT_CONCURRENCY = 5;

/**
 * What waits on each board the person can still see. The access is the last stored check,
 * as in the boards list: opening a board is what asks GitHub again.
 */
export async function listWaitingOf(
    profile: UserDTO
): Promise<BoardWaitingDTO[]> {
    const github = profile.github;
    if (!github) {
        return [];
    }
    const members = await boardMemberRepository.listActiveByGithubId(github.id);
    const boards = await boardRepository.listByIds(
        members
            .filter((member) => member.effectiveRole !== null)
            .map((member) => member.boardId)
    );
    return mapWithConcurrency(boards, COUNT_CONCURRENCY, async (board) => ({
        boardId: board.id,
        ...(await cardRepository.countWaiting(
            board.id,
            findPullRequestStage(board.config)?.key ?? null
        )),
    }));
}
```

Nenhum documento novo e nenhum campo novo; o mapper não muda.

### 10.4 Custo de leitura (`firestore-read-budget`)

A cota gratuita é de 50 mil leituras por dia, e a feature `firestore-read-budget` derrubou o cenário de 2026-11-29 para algo entre 4 e 6 mil por dia (`docs/features/firestore-read-budget/spec.md`). A cobrança de `count()` é de uma leitura por lote de até 1000 entradas de índice (fonte na spec, coletada em 2026-12-09), com mínimo de uma leitura por consulta mesmo quando o resultado é 0.

Por chamada a `/boards/waiting`, com M boards visíveis:

| Origem | Leituras |
|--------|----------|
| Guard de sessão | 0 com o cache de 60 s quente, 2 frio (`guard-cache.ts`) |
| Membros da pessoa | max(1, M) |
| Boards por id (`getAll`) | M |
| Contagens | 3 por board com etapa de PR (2 sem), cada uma abaixo de 1000 cards |
| **Total** | **cerca de 5M** |

Estimativa, não medição: com 3 boards são 15 leituras por chamada; com 10, 50. Supondo 30 chamadas por dia (abrir a página e voltar para a aba), dá 450 leituras por dia com 3 boards (0,9% da cota) e 1.500 com 10 (3%). Cabe no orçamento. O pior caso fica limitado porque não há polling e porque a aba oculta, sem foco ou parada há 5 min não relê.

### 10.5 Front

```
apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/
  (hooks)/useListBoardsWaiting.tsx        novo
  (components)/BoardWaitingCounts.tsx     novo
  (components)/BoardCard.tsx              editado
  (pages)/(home)/BoardsListClient.tsx     editado
apps/app/shared/lib/queryKeys.ts          editado
```

```ts
// apps/app/shared/lib/queryKeys.ts (dentro de boards)
waiting: () => [...queryKeys.boards.all, "waiting"] as const,
```

```tsx
// (hooks)/useListBoardsWaiting.tsx
import type { BoardWaitingDTO } from "@repo/sdk/src/types";
import { useAuthorizedQuery } from "@/shared/hooks/useAuthorizedQuery";
import { apiClient } from "@/shared/lib/client";
import { queryKeys } from "@/shared/lib/queryKeys";

export function fetchBoardsWaiting(): Promise<BoardWaitingDTO[]> {
    return apiClient.board.listWaiting();
}

export function useListBoardsWaiting() {
    const { data, isLoading, error } = useAuthorizedQuery({
        queryKey: queryKeys.boards.waiting(),
        queryFn: fetchBoardsWaiting,
        staleTime: 0,
        refetchOnWindowFocus: true,
    });

    return { data: data ?? [], isLoading, error };
}
```

```tsx
// (components)/BoardWaitingCounts.tsx (esqueleto)
type BoardWaitingCountsProps = {
    waiting: BoardWaitingDTO | undefined;
    loading: boolean;
    pullRequestColumn: string | null;
    boardsDictionary: BoardsDictionary;
};

export function BoardWaitingCounts({ waiting, loading, pullRequestColumn, boardsDictionary }: BoardWaitingCountsProps) {
    if (loading) {
        return <Skeleton aria-hidden className="h-5 w-28 rounded-full" />;
    }
    if (!waiting) {
        return null;
    }
    const waitingCopy = boardsDictionary.list.waiting;
    // monta até três selos com count > 0:
    // waitingInput → <Badge dot variant="warning">
    // failed → <Badge variant="destructive">
    // awaitingPullRequest (só com pullRequestColumn) → <Badge variant="neutral"><GitPullRequestIcon aria-hidden />
    // cada um: <span aria-hidden>{curto}</span><span className="sr-only">{completo, singular ou plural}</span>
    // nenhum selo → return null
    return <div className="flex flex-wrap gap-1.5">{/* selos */}</div>;
}
```

Pseudo-diff de `BoardCard.tsx`:

```diff
 type BoardCardProps = {
     board: BoardViewDTO;
     href: string;
     boardsDictionary: BoardsDictionary;
+    waiting?: BoardWaitingDTO;
+    waitingLoading?: boolean;
 };
 ...
             </div>
+            <BoardWaitingCounts
+                boardsDictionary={boardsDictionary}
+                loading={waitingLoading ?? false}
+                pullRequestColumn={findPullRequestStage(board.config)?.column ?? null}
+                waiting={waiting}
+            />
             <p className="mt-auto flex flex-wrap ...">
```

Pseudo-diff de `BoardsListClient.tsx`:

```diff
 const { data: boards, isLoading, error } = useListBoards();
+const { data: waitingList, isLoading: waitingLoading } = useListBoardsWaiting();
+const waitingByBoard = new Map(waitingList.map((waiting) => [waiting.boardId, waiting]));
 ...
                                     <BoardCard
                                         board={board}
                                         boardsDictionary={boardsDictionary}
                                         href={routes.boards.detail(board.id).url}
+                                        waiting={waitingByBoard.get(board.id)}
+                                        waitingLoading={waitingLoading && board.access.effectiveRole !== null}
                                     />
```

O `loading.tsx` da página não muda: as contagens não entram no carregamento do servidor.

### 10.6 i18n

```ts
// packages/internationalization/translations/apps/app/pages/common/boards.ts, dentro de list
waiting: {
    waitingInput: "{count} aguardando você",
    waitingInputLabel: "{count} cards esperando resposta",
    waitingInputLabelOne: "1 card esperando resposta",
    failed: "{count} com falha",
    failedLabel: "{count} cards com falha",
    failedLabelOne: "1 card com falha",
    pullRequest: "{count} em {column}",
    pullRequestLabel: "{count} cards em {column}",
    pullRequestLabelOne: "1 card em {column}",
},
```

Nenhuma entrada nova em `apiErrors`.

### 10.7 Documentação

`docs/board/SCREENS.md:21`: acrescentar `boards-waiting-overview` na coluna de specs da linha Meus boards.

### 10.8 Ordem de implementação e de commit

1. `feat(sdk)`: `BoardWaitingDTO` e `board.listWaiting()`.
2. `feat(api)`: `cardRepository.countWaiting`, `listWaitingOf`, `GET /boards/waiting`, `count()` no Firestore falso e os dois testes da API.
3. `feat(app)`: `queryKeys.boards.waiting`, `useListBoardsWaiting` e o teste do hook.
4. `feat(app)`: `BoardWaitingCounts`, `BoardCard`, `BoardsListClient` e os testes de componente.
5. `feat(internationalization)`: bloco `list.waiting`.
6. `docs(board)`: linha de Meus boards em `SCREENS.md`.
7. `docs(features)`: `docs/features/boards-waiting-overview/`.

### 10.9 Env

Nenhuma.

## 11. Decisões tomadas sem você

| # | Decisão | Regra | Produto |
|---|---------|-------|---------|
| D1 | Rota própria `GET /boards/waiting` em vez de campo novo em `GET /boards`: a listagem é pré-carregada no servidor e faz `claimPendingFor` e cinco leituras de apoio; separada, os cartões aparecem antes e só as contagens se releem ao voltar para a aba. Mesmo molde de `boards/repositories` e `boards/preview`. | `repo_pattern` | não |
| D2 | Papel efetivo pela última checagem gravada no membro (`effectiveRole !== null`), sem chamar o GitHub por board, como a listagem já faz (`board-list.ts:20-24`). Quem perdeu o repositório some ao abrir o board uma vez; membro nunca checado e dono de board antigo sem membro ficam sem número até a primeira abertura. | `repo_pattern` | não |
| D3 | Baldes disjuntos pelo `state`: `waiting_input` conta em esperando resposta, `failed` em falha, e Aguardando PR só pega `idle`. Card em Aguardando PR com `failed` conta só em falha, igual ao selo do card no board (`cardTurnStatus.ts:90-97`). | `least_impact` | sim |
| D4 | Aguardando PR conta só card parado (`idle`) na etapa da PR. Com `/observe`, `/mediate`, `/fix-checks` ou `/resolve-conflicts` rodando, o card não conta, porque o agente está trabalhando. A spec justifica o balde pelo merge esquecido, que é o card parado. | `spec` | sim |
| D5 | Rascunho com `waiting_input` ou `failed` (escrita de spec que perguntou ou falhou) conta nos dois primeiros baldes: a contagem é por estado, sem filtro de raia. Specs prontas esperando aprovação ficam `idle` e não contam, como a spec manda. | `least_impact` | sim |
| D6 | Sem índice composto e sem mudança em `firestore.indexes.json`: as três contagens só usam igualdade, servidas pelos índices de campo único, como `listByBoard` e `listByStage` já são em produção. | `repo_pattern` | não |
| D7 | Textos visíveis "N aguardando você", "N com falha" e "N em <coluna da PR>", com texto de leitor de tela "N cards esperando resposta" / "1 card…" e equivalentes. "Aguardando você" repete o selo do board e o desenho de Meus boards; a coluna da PR vem do `board.yml`. | `repo_pattern` | sim |
| D8 | Cores dos selos: `warning` com ponto para esperando resposta, `destructive` para falha e `neutral` com ícone de PR para Aguardando PR, como no desenho `Boards.dc.html:69-71` e no selo "PR aberta" do card. | `repo_pattern` | não |
| D9 | Query com `staleTime: 0` e `refetchOnWindowFocus: true`, sem pré-carga no servidor; esqueleto só na primeira leitura e só em board com acesso. Assim a contagem some ao voltar do board depois de responder. | `least_impact` | não |
| D10 | Falha em `/boards/waiting` deixa os cartões como hoje, sem selos e sem mensagem de erro; a listagem não depende das contagens. | `least_impact` | sim |
| D11 | `BoardWaitingDTO` no SDK, ao lado de `BoardViewDTO` em `types/board/member.ts`; nada novo em `@repo/kanban-contract`, que a spec marca sem impacto. | `spec` | não |
| D12 | `docs/board/SCREENS.md` ganha a spec na linha de Meus boards, para o mapa tela → spec continuar certo. | `repo_pattern` | não |

### Pendências de infraestrutura

Nenhuma. Não há índice a publicar, variável de ambiente nem regra do Firestore nova.

## 12. Riscos

- **R1 Acesso atrasado.** Com D2, quem perdeu o repositório no GitHub e não abriu o board desde então ainda vê os números. O nome e o repositório do board já ficam visíveis nesse mesmo intervalo na listagem de hoje.
- **R2 Índice em produção.** O emulador não cobra índice, então a ausência de índice composto só se confirma em produção. Se o Firestore recusar a consulta (`FAILED_PRECONDITION`), a rota responde 500 e os cartões ficam como hoje (D10); a correção seria publicar um índice `card` (`boardId`, `deletedAt`, `state`).
- **R3 Pergunta aberta durante a etapa.** O `ask` grava `pendingAsk` com o card ainda `running` (`card-event.repository.ts:234-251`); o card só vai para `waiting_input` no `complete_stage`. Nesse intervalo curto o board já mostra "Sua vez" e a contagem ainda não. O mesmo vale para a aprovação de plano (`isAwaitingApproval`, card `idle` fora da etapa da PR), que a spec não pediu.
- **R4 Custo com muitos boards.** O custo cresce cerca de cinco leituras por board por chamada (seção 10.4). Com dezenas de boards valeria juntar as contagens num campo do board mantido pelo orquestrador; fora do escopo.
- **R5 Teste existente.** `boardsList.test.tsx` mocka só `useListBoards`; sem mockar o hook novo, ele chamaria o SDK.
