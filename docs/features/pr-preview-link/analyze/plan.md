# Plano: link do deploy de preview da PR no card

Spec de origem: [`specs/features/pr-preview-link.md`](../../../../specs/features/pr-preview-link.md) (aprovada no
board). Branch: `feat/pr-preview-link`. Análise feita dentro de um ciclo do board, sem ninguém para responder:
as decisões estão na seção "Decisões tomadas sem você", cada uma com a regra que a decidiu.

## Etapa 1: análise

### 1. Contexto

Quem decide o merge de um card em Aguardando PR quer abrir a mudança rodando. Repositórios com Vercel, Netlify
ou Cloudflare Pages publicam um preview por PR e avisam o GitHub com o evento `deployment_status`. O board não
assina esse evento (`apps/api/(shared)/lib/pull-request/pull-request-webhook.ts:25-31` lista `pull_request`,
`pull_request_review`, `issue_comment`, `check_suite` e `status`), então o link só aparece na página da PR.

A entrega é pequena porque o caminho já existe para os commit statuses: o `status` também não traz número de
PR e o board acha o card pela cabeça (`headSha`) da PR aberta (`pull-request-webhook.ts:203-226` e `:310-320`).
O preview segue o mesmo trilho: entra como mais um `PullRequestEvent`, vira um campo da PR do card e a tela
mostra só o que pertence à cabeça atual, como faz com os checks (`headChecks`,
`packages/kanban-contract/src/pullRequest.ts:360-367`).

#### Corte de MVP (da spec, sem rediscutir)

1. O webhook trata `deployment_status` do head da PR de um card e guarda, por ambiente, estado e link
   (`environment_url`, com `target_url` como reserva).
2. O card em Aguardando PR mostra o link do preview e o estado; um push novo na PR troca o link pelo do sha
   novo.
3. Sem deployment no repositório, o card não mostra nada novo.

#### Fora de escopo

- Passar o link do preview ao `/test` (o `get_card` dos agentes não muda).
- Ler o link do comentário do bot do provedor quando não há evento de deployment.
- Mostrar o preview na visão Lista (`BoardListView.tsx` não muda), como recomenda a spec.
- Ler deployments pela API REST na sincronização da PR ("Sincronizar agora" e a leitura do board). Só o webhook
  alimenta o preview (D4).
- Filtrar ambientes de produção. O casamento pelo sha da cabeça de uma PR aberta já deixa o deploy da base de
  fora (D9).

#### Apps impactados

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Tipo `PullRequestPreview`, campo `previews` na `CardPullRequest`, evento `deployment_status` no `PullRequestEvent`, helpers `safePreviewUrl`, `headPreviews`, `previewSummary` |
| `packages/sdk` | `CardPullRequestDTO.previews` passa a ser obrigatório e já filtrado pela cabeça |
| `apps/api` | Schema Zod do evento, parser no webhook, mapper do card (leitura, gravação e DTO), script `github-webhook` do emulador |
| `apps/app` | Seção "Preview" no detalhe (`CardPullRequest.tsx`) e uma linha no card de Aguardando PR (`BoardCardItem.tsx`) |
| `packages/internationalization` | Chaves novas em `board.card.pullRequest` e `cardDetail.pullRequest` |
| Docs | `docs/board/ACCESS.md` e `kit/README.md` (permissão e evento novos do GitHub App) |
| Infra | Assinar `Deployment status` e dar `Deployments: Read-only` ao GitHub App (pendência, fora do código) |

Guard: nenhuma rota nova. A entrada é o webhook do GitHub, que já valida a assinatura
(`apps/api/app/(routes)/github/webhook/route.ts:123-135`) e confere que a instalação do evento é a do board
(`pull-request-webhook.ts:347-354`). A leitura do card continua pelas rotas existentes, com `requireBoardApi`.

### 1.1 Fontes

- Spec `specs/features/pr-preview-link.md`, lida por inteiro.
- Formato do payload: a documentação do GitHub ("Webhook events and payloads", `deployment_status`) não pôde
  ser lida nesta sessão porque o `WebFetch` não foi liberado. A fonte usada foi o schema OpenAPI da API REST do
  GitHub que já está no lockfile (`@octokit/openapi-types@12.11.0`, `types.d.ts`, consultado em 2026-12-14),
  que descreve os mesmos objetos que o webhook embute:
  - `deployment-status`: `id: number`, `state: "error" | "failure" | "inactive" | "pending" | "success" |
    "queued" | "in_progress"`, `environment?: string`, `target_url: string` (marcado como obsoleto, com
    padrão `""`), `environment_url?: string` (padrão `""`), `log_url?: string`, `description: string`.
  - `deployment`: `id: number`, `sha: string`, `ref: string` ("branch, tag, or sha"), `environment: string`,
    `transient_environment?: boolean`, `production_environment?: boolean`.
  - O payload não traz número de PR. O evento chega com `action: "created"` e exige a permissão `Deployments`
    no App; esses dois pontos vêm da documentação de webhooks, que não foi relida hoje. Por isso o schema não
    exige `action` e o `/test` confere um payload real quando houver (ver §8).
- Precedentes lidos: `docs/features/pr-checks-autofix/analyze/plan.md` (formato do plano e das decisões),
  `docs/features/webhook-delivery-dedup/STATE.md` (dedup por `X-GitHub-Delivery`, que já cobre este evento
  sem mudança, porque a rota grava a entrega quando `handled` é verdadeiro: `route.ts:101-103`).
- Referência visual: `docs/board/SCREENS.md:31` aponta o desenho `CardPr` para o card aguardando PR. O desenho
  não tem preview; a seção nova segue a forma da lista de checks que já está na tela.

### 2. Dados (Firestore)

Coleção `card`, campo `pullRequest` (objeto embutido; não há coleção nova nem índice novo).

| Campo | Tipo | Default | `null`? | Por quê |
|-------|------|---------|---------|---------|
| `pullRequest.previews` | array de `PullRequestPreview` | ausente (lê como `[]`) | não | Um item por ambiente, da cabeça que o recebeu |
| `previews[].environment` | string (até 100 caracteres) | - | não | Chave do item; nome que o provedor dá ao ambiente |
| `previews[].state` | `"pending" \| "queued" \| "in_progress" \| "success" \| "failure" \| "error"` | - | não | Estado do último status recebido; `inactive` remove o item |
| `previews[].url` | string `http(s)` (até 2048) | - | sim | `environment_url`, senão `target_url`; `null` quando nenhum é um link válido |
| `previews[].deploymentId` | number | - | não | Ordena eventos fora de ordem |
| `previews[].statusId` | number | - | não | Ordena status do mesmo deployment |
| `previews[].headSha` | string | - | não | Sha do deployment; a tela só mostra os da cabeça atual |
| `previews[].at` | `Timestamp` | - | não | Quando o board recebeu o status |

- Teto de 5 itens guardados (`MAX_PULL_REQUEST_PREVIEWS`), como o `MAX_PULL_REQUEST_CHECKS = 20` dos checks
  (`pullRequest.ts:33`).
- O campo é opcional no tipo (`previews?:`), como `checksAttemptSha?` (`pullRequest.ts:96`): cards gravados
  antes leem `[]`, e os construtores de `CardPullRequest` existentes (`pull-request-open.ts:163`,
  `pull-request-sync.ts:105-128`) não precisam mudar.
- Consultas: nenhuma nova. O casamento pela cabeça usa `openPullRequestNumbersAt`
  (`pull-request-webhook.ts:310-320`), que lê os cards do board com `cardRepository.listByBoard` e filtra em
  memória, o mesmo custo que um `status` já tem hoje. Um deploy da Vercel manda de 2 a 3 status por ambiente; o
  volume de um board pessoal cabe nisso (R2).
- Dados existentes: nenhuma migração. Sem o campo, o card mostra o que mostra hoje.

### 3. Contrato `@repo/sdk`

`CardPullRequestDTO` (`packages/sdk/src/types/board/card.ts:64-77`) é um `Omit` da `CardPullRequest`, então o
campo novo passaria sozinho como opcional. O plano o torna obrigatório no DTO e já filtrado pela cabeça, para a
tela não repetir a regra:

```ts
export type CardPullRequestDTO = Omit<
    CardPullRequest,
    | "dispatchAs"
    | "commentRunsAt"
    | "unhandledCommentAt"
    | "nodeId"
    | "conflictRunsAt"
    | "checksRunsAt"
    | "previews"
> & {
    checksSummary: PullRequestChecksSummary;
    reviewsSummary: PullRequestReviewState | null;
    pendingComment: boolean;
    /** Deploy previews of the current head, one per environment. */
    previews: PullRequestPreview[];
};
```

Nenhuma action nova no SDK. Quem quebra: fixtures de teste do app que montam um `CardPullRequestDTO` à mão
precisam de `previews: []` (o `typecheck` aponta cada uma).

### 4. API

#### 4.1 Entrada

`POST /github/webhook` já existe. A mudança é acrescentar `"deployment_status"` a
`PULL_REQUEST_WEBHOOK_EVENTS` (`pull-request-webhook.ts:25-31`). O `applyWebhookEvent` responde
`{ invalid: false, handled: false }` para evento que não conhece
(`apps/api/(shared)/lib/github/github-webhook-events.ts:63-68`), então a rota repassa ao handler de PR
(`route.ts:151-162`) sem mudança.

#### 4.2 Validação na borda (Zod)

`deploymentStatusEventSchema` em `apps/api/(shared)/validation/github-webhook.schema.ts`, ao lado do
`statusEventSchema` (`:58-65`). Só os campos lidos, com `nullish` nos links porque o GitHub manda `""` ou omite.

#### 4.3 Parser

`parseDeploymentStatus` devolve `{ numbers: [], headSha: deployment.sha, event }`, igual ao `parseStatus`
(`:203-226`). O `handlePullRequestWebhook` já troca `numbers` pelas PRs abertas daquela cabeça quando
`headSha` vem preenchido (`:355-358`). Devolve `null` (ignora) quando o `state` não é um dos sete conhecidos.
O link sai de `safePreviewUrl(environment_url) ?? safePreviewUrl(target_url)`.

#### 4.4 Aplicação no card

`applyPullRequestEvent` ganha o caso `deployment_status`, com a regra em `withPreview`:

- Chave: `environment`. Um item por ambiente.
- Ordem: um evento só substitui o item guardado se `(deploymentId, statusId)` for maior ou igual ao guardado.
  O GitHub não garante ordem de entrega; sem isso um `in_progress` atrasado apagaria um `success`, e um redeploy
  antigo do mesmo sha voltaria por cima do novo.
- `inactive` remove o item do ambiente (quando passa na regra de ordem). O GitHub marca como `inactive` o
  deployment anterior quando um novo do mesmo ambiente fica pronto.
- Teto: `.slice(-MAX_PULL_REQUEST_PREVIEWS)`.

Um push troca o link: o `synchronize` zera `previews` junto com `checks` (`pullRequest.ts:236-244`), e o
`applyPullRequestSnapshot` (`:579-601`) mantém só os itens do `snapshot.headSha`. Mesmo que um item velho
sobre, o DTO filtra pela cabeça.

O `applyToCard` (`pull-request-webhook.ts:259-308`) não muda: o evento novo não cai em nenhum ramo de efeito
colateral (não fecha, não roda comando de comentário, não chama `fixChecksAutomatically`).

#### 4.5 Persistência e mapper

`apps/api/(shared)/mappers/card.mapper.ts`:

- `toPreview` (novo, ao lado de `toCheck`, `:383-403`): descarta item sem `environment`, com `state` fora da
  lista, ou sem números; passa `url` de novo por `safePreviewUrl`, para um valor gravado fora da regra não
  chegar à tela.
- `toPullRequest` (`:441-488`): `previews: listOf(pr.previews, toPreview)`.
- `pullRequestDocument` (`:493-521`): `previews: (pullRequest.previews ?? []).map((p) => ({ ...p, at: toDate(p.at) }))`.
- `toPullRequestDTO` (`:628-650`): `previews: headPreviews(pullRequest.previews, pullRequest.headSha)`.

#### 4.6 Erros

Nenhum `error.code` novo. Payload fora do formato responde o `GITHUB_WEBHOOK_PAYLOAD_INVALID` (400) que já
existe e já tem texto em `apiErrors` (`packages/internationalization/translations/packages/shared/utils.ts:52`);
falha ao gravar responde `GITHUB_WEBHOOK_PROCESSING_FAILED` (503), como hoje.

### 5. Front-end (`apps/app`)

#### 5.1 Telas

Sem rota nova. Duas superfícies, ambas client components que já existem:

`Detalhe do card · a seção Pull request ganha "Preview" · estados: vazio (some), em andamento, pronto, falhou`

- `boards/(components)/CardPullRequest.tsx`, dentro de `PullRequestDetails` (`:113-278`), uma `<section>` nova
  entre o bloco do título (`:159-199`) e a seção de checks (`:200-243`). Aparece só com `pullRequest.state ===
  "open"` e `pullRequest.previews.length > 0`.
- Mesmo desenho da lista de checks: `h3` com `SUBHEADING_CLASS`, `<ul>` com um `<li>` por ambiente, ponto de
  cor (`size-1.5 rounded-full`), nome do ambiente e o estado à direita em `text-xs text-muted-foreground`.
- Com `url`, o nome do ambiente é um `<a href target="_blank" rel="noopener noreferrer">`, com a classe do
  link da PR (`:160-161`) e `title` vindo do dicionário. Sem `url`, o nome é texto.
- Tons: `PREVIEW_DOT = { pending: "bg-muted-foreground", success: "bg-success", failure: "bg-destructive" }`,
  por `previewSummary(state)`. O estado `pending` usa `motion-safe:animate-pulse` no ponto, como o
  `pendingComment` (`:192`).

`Card no quadro · linha do preview em Aguardando PR · estados: sem preview (nada), um preview, vários`

- `boards/(components)/BoardCardItem.tsx`, componente novo `PreviewLinks` dentro de `CardMeta` (`:125-157`),
  só quando `pullRequest.state === "open" && card.lane === "stage"` (a mesma condição do `PullRequestLine`,
  `:57`) e há preview.
- Um preview: um link "Preview" com o ponto de estado antes e o estado em `sr-only`, como o
  `PullRequestLine` faz com os checks (`:59-73`).
- Dois ou mais: os dois primeiros, cada um com o nome do ambiente truncado (`max-w-32 truncate`, `title` com o
  nome inteiro), e `+N` para o resto. O detalhe lista todos.
- O `<a>` leva `draggable={false}`, como o link do título (`:214`), para arrastar o card não arrastar o link.
- `hasPullRequestLine` (`:135-138`) já cobre a condição; nada muda para cards sem PR.

Componentes do `@repo/design-system` reutilizados: nenhum novo; as duas telas usam elementos e classes que
os vizinhos já usam (`cn`, tokens `bg-success`/`bg-destructive`/`text-muted-foreground`). Sem referência da
Uizze nesta análise (MCP não usado).

Motion: só o `animate-pulse` já usado na tela, sob `motion-safe`. Não há transição nova, então não houve
auditoria do `improve-animations`.

#### 5.2 Dados

Sem hook novo nem `queryKey` novo: o preview chega no `CardDTO` que o quadro e o detalhe já buscam e é
invalidado pelos mesmos caminhos (o webhook não empurra nada ao cliente; a tela vê o preview na próxima leitura
do card, igual aos checks).

#### 5.3 Formulários e tabelas

N/A.

### 5.4 i18n (pt-br)

`packages/internationalization/translations/apps/app/pages/common/boards.ts`:

```ts
// board.card.pullRequest (:467-475)
preview: {
    label: "Preview",
    more: "+{count}",
    open: "Abrir {environment} em nova aba",
    state: {
        pending: "preview em andamento",
        success: "preview pronto",
        failure: "preview falhou",
    },
},

// cardDetail.pullRequest (:1122-...), depois de `checks`
previews: {
    title: "Preview",
    open: "Abrir {environment} em nova aba",
    state: {
        pending: "Em andamento",
        success: "Pronto",
        failure: "Falhou",
    },
},
```

Nenhum código em `apiErrors`.

### 6. Autorização e segurança

- Quem vê o preview: quem já lê o card (`requireBoardApi`, qualquer papel efetivo, inclusive `viewer`). O link
  é o mesmo que aparece na PR para quem tem acesso ao repositório; não há ação nova.
- O link vem de terceiro (regra de ouro 16). `safePreviewUrl` aceita só `http:` e `https:` (via `new URL`),
  recusa string vazia, `javascript:`, `data:`, URL malformada e mais de 2048 caracteres. Roda no parser (antes
  de gravar) e no mapper (antes de sair no DTO). O React escapa o texto do nome do ambiente.
- O link abre com `target="_blank" rel="noopener noreferrer"`, como o link da PR (`CardPullRequest.tsx:163`).
- O evento só vale para um board cuja instalação é a do evento (`pull-request-webhook.ts:347-354`) e só cai num
  card com PR aberta naquela cabeça. Um repositório sem board ou um sha sem PR aberta respondem `handled: false`.
- Nenhum segredo novo; `log_url` e `description` não são lidos.
- Preview protegido por senha do provedor abre a tela de login dele; o board não contorna isso (risco da spec).

### 7. Testes (nível mais barato que prova)

| Arquivo | Nível | O que prova |
|---------|-------|-------------|
| `packages/kanban-contract/__tests__/pullRequest.test.ts` | unitário puro | `applyPullRequestEvent` com `deployment_status`: acrescenta por ambiente; substitui o mesmo ambiente; ignora `(deploymentId, statusId)` menor; `inactive` remove; teto de 5. `synchronize` zera `previews`. `applyPullRequestSnapshot` mantém só os da cabeça nova. `headPreviews` filtra por sha e devolve `[]` com `headSha` `null` ou campo ausente. `safePreviewUrl`: `https` e `http` passam; `""`, `null`, `javascript:alert(1)`, `data:`, malformada e 2049 caracteres viram `null`. `previewSummary` dos seis estados |
| `apps/api/__tests__/pullRequestWebhook.test.ts` | unitário com `vi.mock` do repositório (padrão do arquivo) | `parsePullRequestWebhook("deployment_status")`: lê ambiente, estado, ids e sha; prefere `environment_url`; cai para `target_url` quando o primeiro é `""` ou ausente; link `javascript:` vira `url: null`; estado desconhecido devolve `null`; payload sem `deployment` devolve `"invalid"`. `handlePullRequestWebhook`: grava o preview no card cuja PR aberta tem a cabeça; ignora sha sem PR aberta; ignora outra instalação; não chama o conserto automático de checks |
| `apps/api/__tests__/cardMapper.test.ts` | unitário | `toPullRequest` lê `previews` com `Timestamp`, descarta item inválido e zera link fora da regra; `pullRequestDocument` grava `at` como `Date`; `toCardDTO` só expõe os previews da cabeça e devolve `previews: []` para card antigo |
| `apps/api/__tests__/githubWebhookScript.test.ts` | unitário | Os tipos novos do script geram payload que o parser aceita. O `it.each` atual espera `numbers: [número]`; os tipos de preview esperam `numbers: []` e `headSha` da PR |
| `apps/app/__tests__/cardPullRequest.test.tsx` | componente (jsdom) | Detalhe: sem previews não há seção "Preview"; com um pronto, o link tem `href`, `target="_blank"` e `rel="noopener noreferrer"` e o texto "Pronto"; sem `url`, o nome não é link; PR fechada não mostra a seção. Card (`describe("BoardCardItem pull request line")`, `:692`): um preview mostra "Preview" e o estado para leitor de tela; três previews mostram dois nomes e "+1"; card em Tarefas com PR fechada não mostra preview |

Nenhum teste de emulador: o objeto do teste é a regra do evento e da tela, não a infraestrutura. A gravação do
array com `Timestamp` segue o mesmo `pullRequestDocument` que os checks já usam.

### 8. O que o `/test` vai percorrer

Ambiente: emulador + `pnpm seed` + `pnpm dev`, com `GITHUB_WEBHOOK_SECRET` exportado na API e no shell do
script. Os estados saem do script do emulador, estendido nesta entrega:

```bash
pnpm --filter api github-webhook <boardId> <slug> preview-pending
pnpm --filter api github-webhook <boardId> <slug> preview-success
pnpm --filter api github-webhook <boardId> <slug> preview-failure
pnpm --filter api github-webhook <boardId> <slug> preview-success --app api   # segundo ambiente
pnpm --filter api github-webhook <boardId> <slug> synchronize
```

Fluxos:

1. Card do seed em Aguardando PR com PR aberta e sem preview: quadro e detalhe iguais ao que eram antes.
2. `preview-pending`: o card mostra "Preview" com ponto neutro; o detalhe mostra a seção com "Em andamento".
3. `preview-success`: o link aparece no card e no detalhe; clicar abre em nova aba (conferir `rel` e `target`
   no DOM).
4. Segundo ambiente (`--app api`): o card mostra os dois nomes; um terceiro mostra "+1".
5. `synchronize`: o preview some do card e do detalhe até chegar um status do sha novo; `preview-success`
   depois dele mostra o link do sha novo.
6. Visão Lista: nada muda.
7. Tema claro e escuro, desktop e mobile (375 px): o nome longo de ambiente trunca sem quebrar a linha do card.

Payload real: se houver um repositório com Vercel instalado no App de dev, o `/test` registra no relatório os
campos de um `deployment_status` real (sem URL privada nem nome de pessoa). Sem isso, registra que não houve.

### 9. Critérios de aceite

# Critérios de Aceite (Checklist)

- [ ] **Card sem deployment fica como antes**
  Num repositório que nunca publicou deployment, o card em Aguardando PR e o detalhe mostram exatamente o que
  mostravam antes desta entrega. A seção "Preview" não aparece no detalhe, nem vazia nem com texto de "nenhum
  preview". Um card gravado antes do campo existir lê `previews` como lista vazia.

- [ ] **Status de deploy chega ao card pela cabeça da PR**
  Um `deployment_status` cujo `deployment.sha` é a cabeça de uma PR aberta de um card grava um preview naquele
  card, com ambiente, estado e link. O evento não traz número de PR, e o board não procura por número. Um sha
  que nenhuma PR aberta tem, um repositório sem board ou um evento de outra instalação respondem
  `{ data: { handled: false } }` com 200 e não gravam nada.

- [ ] **Link: `environment_url` primeiro, `target_url` como reserva**
  Quando os dois vêm preenchidos, o link é o `environment_url`. Quando o `environment_url` vem `""`, `null` ou
  ausente, o link é o `target_url`. Quando nenhum é um `http(s)` válido, o preview é gravado sem link e a tela
  mostra o nome do ambiente como texto, com o estado.

- [ ] **Link perigoso não chega à tela**
  Um `environment_url` como `javascript:alert(1)`, `data:text/html,...`, uma URL malformada ou com mais de 2048
  caracteres não é gravado nem renderizado. Um valor desses já gravado no documento sai do mapper como `null`.
  Todo link renderizado abre em nova aba com `rel="noopener noreferrer"`.

- [ ] **Estado do preview**
  `pending`, `queued` e `in_progress` aparecem como "Em andamento" (ponto neutro pulsando, parado com
  `prefers-reduced-motion`); `success` como "Pronto" (ponto verde); `failure` e `error` como "Falhou" (ponto
  vermelho). Um estado que o board não conhece é ignorado e o webhook responde 200 com `handled: false`.

- [ ] **Um preview por ambiente, na ordem certa**
  Dois status do mesmo ambiente deixam um item só, com o estado do mais novo. Um status atrasado (de
  `deploymentId` ou `statusId` menor) que chega depois do `success` não o substitui. Um `inactive` remove o
  ambiente. São guardados no máximo 5 ambientes.

- [ ] **Push troca o link**
  Depois de um push (`synchronize`), o preview do sha anterior some do card e do detalhe. O link volta quando
  chega um status do sha novo, já com o link novo. Uma sincronização que descobre uma cabeça nova também
  esconde o preview antigo.

- [ ] **Card em Aguardando PR**
  Com um preview, o card mostra "Preview" com o ponto de estado, e o leitor de tela lê o estado. Com dois, o
  card mostra os dois nomes de ambiente, truncados com o nome inteiro no `title`. Com três ou mais, mostra os
  dois primeiros e "+N". Arrastar o card pelo link não arrasta o link.

- [ ] **Só PR aberta, só no lugar certo**
  O card mostra o preview só em Aguardando PR com a PR aberta; um card em Tarefas com PR fechada não mostra. O
  detalhe mostra a seção só com a PR aberta. A visão Lista não muda.

- [ ] **Entrega repetida**
  O mesmo `X-GitHub-Delivery` reenviado depois de gravar o preview responde `repeated: true` e não grava de
  novo, pela deduplicação que já existe. Um payload sem `deployment` responde 400 com
  `GITHUB_WEBHOOK_PAYLOAD_INVALID`.

- [ ] **Qualquer papel vê**
  `viewer`, `operator`, `maintainer` e `owner` veem o preview do mesmo jeito; não há botão nem ação nova.

- [ ] **Tema e responsivo**
  No tema claro e no escuro, os três tons do ponto têm contraste visível sobre o fundo do card. Em 375 px, o
  nome longo de ambiente trunca sem empurrar o menu do card nem quebrar a linha da PR.

## Etapa 2: blueprint técnico

### 10.1 Contrato (`packages/kanban-contract/src/pullRequest.ts`)

```ts
export const MAX_PULL_REQUEST_PREVIEWS = 5;
export const MAX_PREVIEW_URL_LENGTH = 2048;
export const MAX_PREVIEW_ENVIRONMENT_LENGTH = 100;

export const PULL_REQUEST_PREVIEW_STATES = [
    "pending",
    "queued",
    "in_progress",
    "success",
    "failure",
    "error",
] as const;
export type PullRequestPreviewState = (typeof PULL_REQUEST_PREVIEW_STATES)[number];
export type PullRequestPreviewSummary = "pending" | "success" | "failure";

/** The latest deployment status of one environment for a head. */
export type PullRequestPreview = {
    environment: string;
    state: PullRequestPreviewState;
    url: string | null;
    deploymentId: number;
    statusId: number;
    headSha: string;
    at: string;
};

// CardPullRequest ganha:
    previews?: PullRequestPreview[];

// PullRequestEvent ganha:
    | {
          kind: "deployment_status";
          environment: string;
          state: PullRequestPreviewState | "inactive";
          url: string | null;
          deploymentId: number;
          statusId: number;
          headSha: string;
          at: string;
      }

export function safePreviewUrl(value: string | null | undefined): string | null {
    if (!value || value.length > MAX_PREVIEW_URL_LENGTH) return null;
    try {
        const url = new URL(value);
        return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
    } catch {
        return null;
    }
}

export function previewSummary(state: PullRequestPreviewState): PullRequestPreviewSummary {
    if (state === "success") return "success";
    return state === "failure" || state === "error" ? "failure" : "pending";
}

export function headPreviews(
    previews: PullRequestPreview[] | undefined,
    headSha: string | null
): PullRequestPreview[] {
    return headSha === null ? [] : (previews ?? []).filter((preview) => preview.headSha === headSha);
}

const isOlder = (stored: PullRequestPreview, event: { deploymentId: number; statusId: number }) =>
    stored.deploymentId > event.deploymentId ||
    (stored.deploymentId === event.deploymentId && stored.statusId > event.statusId);

function withPreview(previews: PullRequestPreview[], event: DeploymentStatusEvent): PullRequestPreview[] {
    const stored = previews.find((item) => item.environment === event.environment);
    if (stored !== undefined && isOlder(stored, event)) return previews;
    const others = previews.filter((item) => item.environment !== event.environment);
    if (event.state === "inactive") return others;
    const { kind: _kind, ...preview } = event;
    return [...others, { ...preview, state: event.state }].slice(-MAX_PULL_REQUEST_PREVIEWS);
}

// applyPullRequestEvent:
        case "synchronize":
            return { ...pullRequest, /* campos de hoje */, checks: [], previews: [] };
        case "deployment_status":
            return { ...pullRequest, previews: withPreview(pullRequest.previews ?? [], event) };

// applyPullRequestSnapshot:
        previews: headPreviews(pullRequest.previews, snapshot.headSha),
```

`DeploymentStatusEvent` é `Extract<PullRequestEvent, { kind: "deployment_status" }>`. Tudo exportado pelo
`index.ts` do pacote, que já reexporta `pullRequest.ts`. `pullRequestSnapshotChanged` não muda: a
sincronização não lê deployments, então o preview não pesa na decisão de gravar.

### 10.2 SDK (`packages/sdk/src/types/board/card.ts`)

Pseudo-diff na §3: `"previews"` entra no `Omit` e volta como `previews: PullRequestPreview[]` obrigatório.
Importa `PullRequestPreview` de `@repo/kanban-contract`.

### 10.3 API

Schema (`apps/api/(shared)/validation/github-webhook.schema.ts`):

```ts
export const deploymentStatusEventSchema = z.object({
    deployment_status: z.object({
        id: z.number().int(),
        state: z.string().min(1),
        environment_url: z.string().nullish(),
        target_url: z.string().nullish(),
    }),
    deployment: z.object({
        id: z.number().int(),
        sha: z.string().min(1),
        environment: z.string().min(1),
    }),
    repository: repositoryRefSchema,
    installation: installationSchema,
});
```

Parser (`apps/api/(shared)/lib/pull-request/pull-request-webhook.ts`):

```ts
export const PULL_REQUEST_WEBHOOK_EVENTS = [
    "pull_request",
    "pull_request_review",
    "issue_comment",
    "check_suite",
    "status",
    "deployment_status",
] as const;

const PREVIEW_EVENT_STATES = new Set<string>([...PULL_REQUEST_PREVIEW_STATES, "inactive"]);

function parseDeploymentStatus(payload: unknown, at: string): ParsedPullRequestWebhook | null | "invalid" {
    const parsed = deploymentStatusEventSchema.safeParse(payload);
    if (!parsed.success) return "invalid";
    const { deployment_status: status, deployment } = parsed.data;
    if (!PREVIEW_EVENT_STATES.has(status.state)) return null;
    return {
        repositoryFullName: parsed.data.repository.full_name,
        installationId: parsed.data.installation?.id ?? null,
        numbers: [],
        headSha: deployment.sha,
        event: {
            kind: "deployment_status",
            environment: deployment.environment.slice(0, MAX_PREVIEW_ENVIRONMENT_LENGTH),
            state: status.state as PullRequestPreviewState | "inactive",
            url: safePreviewUrl(status.environment_url) ?? safePreviewUrl(status.target_url),
            deploymentId: deployment.id,
            statusId: status.id,
            headSha: deployment.sha,
            at,
        },
    };
}

// parsePullRequestWebhook:
        case "deployment_status":
            return parseDeploymentStatus(payload, at);
```

Payload de exemplo (reduzido ao que o board lê):

```json
{
  "action": "created",
  "deployment_status": {
    "id": 9001,
    "state": "success",
    "environment_url": "https://app-git-feat-x-acme.vercel.app",
    "target_url": "https://vercel.com/acme/app/abc123"
  },
  "deployment": { "id": 42, "sha": "4f1c0e9", "environment": "Preview – app", "ref": "4f1c0e9" },
  "repository": { "full_name": "acme/app" },
  "installation": { "id": 1 }
}
```

Resposta: `{ "data": { "handled": true } }` quando gravou num card; `{ "data": { "handled": false } }` quando
não havia card; `{ "data": { "handled": false, "repeated": true } }` na entrega repetida.

| `error.code` | Status | Quando |
|--------------|--------|--------|
| `GITHUB_WEBHOOK_PAYLOAD_INVALID` | 400 | Payload sem `deployment` ou `deployment_status` no formato (já existe) |
| `GITHUB_WEBHOOK_SIGNATURE_INVALID` | 401 | Assinatura errada (já existe) |
| `GITHUB_WEBHOOK_PROCESSING_FAILED` | 503 | Falha ao ler o board ou gravar o card (já existe) |

Documento gravado (dentro de `card.pullRequest`):

```ts
previews: [
    {
        environment: "Preview – app",
        state: "success",
        url: "https://app-git-feat-x-acme.vercel.app/",
        deploymentId: 42,
        statusId: 9001,
        headSha: "4f1c0e9",
        at: Timestamp,
    },
]
```

Mapper (`apps/api/(shared)/mappers/card.mapper.ts`): ver §4.5.

Script do emulador (`apps/api/scripts/githubWebhookPayload.mjs`):

```js
export const WEBHOOK_EVENTS = [
    // os de hoje...
    "preview-pending",
    "preview-success",
    "preview-failure",
];

const preview = (state) => ({
    event: "deployment_status",
    body: {
        action: "created",
        deployment_status: {
            id: Date.now(),
            state,
            environment_url: state === "success" ? `https://${app}-preview.example.com` : "",
            target_url: `https://deploys.example.com/${app}`,
        },
        deployment: { id: Date.now(), sha: pr.head.sha, environment: `Preview – ${app}` },
        repository,
        installation,
    },
});
```

`--app` (já existe no script) escolhe o ambiente, o que dá o segundo e o terceiro preview no `/test`. O
`id` por `Date.now()` faz cada chamada ser mais nova que a anterior. O cabeçalho de uso do
`scripts/github-webhook.mjs` lista os eventos a partir de `WEBHOOK_EVENTS` e não muda.

### 10.4 App

Árvore (só arquivos existentes):

```
apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/
  CardPullRequest.tsx   ← seção PullRequestPreviews dentro de PullRequestDetails
  BoardCardItem.tsx     ← PreviewLinks dentro de CardMeta
```

`CardPullRequest.tsx`:

```tsx
const PREVIEW_DOT = {
    pending: "bg-muted-foreground motion-safe:animate-pulse",
    success: "bg-success",
    failure: "bg-destructive",
} as const;

function PullRequestPreviews({ previews, copy }: { previews: PullRequestPreview[]; copy: PullRequestCopy }) {
    return (
        <section className="flex flex-col gap-1.5">
            <h3 className={SUBHEADING_CLASS}>{copy.previews.title}</h3>
            <ul className="flex flex-col gap-1 text-sm">
                {previews.map((preview) => {
                    const summary = previewSummary(preview.state);
                    return (
                        <li className="flex items-center gap-2" key={preview.environment}>
                            <span aria-hidden className={cn("size-1.5 shrink-0 rounded-full", PREVIEW_DOT[summary])} />
                            {preview.url === null ? (
                                <span className="min-w-0 flex-1 truncate">{preview.environment}</span>
                            ) : (
                                <a
                                    className="min-w-0 flex-1 truncate underline-offset-2 hover:text-signal hover:underline"
                                    href={preview.url}
                                    rel="noopener noreferrer"
                                    target="_blank"
                                    title={fillMessage(copy.previews.open, { environment: preview.environment })}
                                >
                                    {preview.environment}
                                </a>
                            )}
                            <span className="shrink-0 text-muted-foreground text-xs">
                                {copy.previews.state[summary]}
                            </span>
                        </li>
                    );
                })}
            </ul>
        </section>
    );
}

// PullRequestDetails, entre o bloco do título e a seção de checks:
{pullRequest.state === "open" && pullRequest.previews.length > 0 ? (
    <PullRequestPreviews copy={copy} previews={pullRequest.previews} />
) : null}
```

`BoardCardItem.tsx`:

```tsx
const MAX_CARD_PREVIEWS = 2;

function PreviewLinks({ card, boardsDictionary }: { card: CardDTO; boardsDictionary: BoardsDictionary }) {
    const previewCopy = boardsDictionary.board.card.pullRequest.preview;
    const { pullRequest } = card;
    if (pullRequest?.state !== "open" || card.lane !== "stage" || pullRequest.previews.length === 0) {
        return null;
    }
    const single = pullRequest.previews.length === 1;
    const shown = pullRequest.previews.slice(0, MAX_CARD_PREVIEWS);
    const hidden = pullRequest.previews.length - shown.length;
    return (
        <>
            {shown.map((preview) => {
                const summary = previewSummary(preview.state);
                const label = single ? previewCopy.label : preview.environment;
                const dot = <span aria-hidden className={cn("size-1.5 shrink-0 rounded-full", CHECKS_DOT[summary])} />;
                const state = <span className="sr-only">{previewCopy.state[summary]}</span>;
                return preview.url === null ? (
                    <span className="flex min-w-0 items-center gap-1.5" key={preview.environment} title={preview.environment}>
                        {dot}<span className="max-w-32 truncate">{label}</span>{state}
                    </span>
                ) : (
                    <a
                        className="flex min-w-0 items-center gap-1.5 hover:text-foreground hover:underline"
                        draggable={false}
                        href={preview.url}
                        key={preview.environment}
                        rel="noopener noreferrer"
                        target="_blank"
                        title={fillMessage(previewCopy.open, { environment: preview.environment })}
                    >
                        {dot}<span className="max-w-32 truncate">{label}</span>{state}
                    </a>
                );
            })}
            {hidden > 0 ? <span>{fillMessage(previewCopy.more, { count: hidden })}</span> : null}
        </>
    );
}

// CardMeta, logo depois de <PullRequestLine />:
<PreviewLinks boardsDictionary={boardsDictionary} card={card} />
```

`CHECKS_DOT` (`BoardCardItem.tsx:38-42`) já tem as três chaves `pending`/`success`/`failure` e serve aos dois.
O `/develop` decide se extrai o JSX repetido (ponto, rótulo, estado) para um fragmento local; o desenho acima
mostra a intenção, não a forma final.

### 10.5 i18n

Chaves na §5.4. Rodar a skill `/i18n-sync` para validar o formato. Nenhum `apiErrors` novo.

### 10.6 Docs

- `docs/board/ACCESS.md:14-22`: linha nova `| Deployments: read | Link e estado do deploy de preview da PR
  (evento deployment_status). Sem ela o evento não chega e o card não mostra preview |` e
  `deployment_status` na linha de Webhooks.
- `kit/README.md:132` e `:139`: acrescentar `Deployments: Read-only` e o evento `Deployment status` à lista
  do App, com uma frase dizendo que sem eles o card só não mostra o preview.
- Não há manifesto do GitHub App no repositório (procurado `app.yml` e `*manifest*`; só aparecem
  `apps/app/app/manifest.ts`, que é o manifesto PWA, e arquivos de skills). A configuração do App é manual e
  fica nas pendências de infra.

### 10.7 Ordem de implementação e commits

Um commit por pacote ou app, na ordem de dependência (`.claude/rules/git-commits.md`):

1. `feat(kanban-contract): track deploy previews on the card pull request`: `pullRequest.ts` + testes em
   `packages/kanban-contract/__tests__/pullRequest.test.ts`.
2. `feat(sdk): expose head deploy previews on the pull request dto`: `packages/sdk/src/types/board/card.ts`.
3. `feat(api): read deployment_status webhooks into card previews`: schema, parser, testes de
   `pullRequestWebhook.test.ts`.
4. `feat(api): persist and expose pull request previews`: `card.mapper.ts` + `cardMapper.test.ts`.
5. `chore(api): send preview deployment statuses from the webhook script`: `githubWebhookPayload.mjs` +
   `githubWebhookScript.test.ts`.
6. `feat(app): show deploy previews on the pull request card and detail`: `CardPullRequest.tsx`,
   `BoardCardItem.tsx`, `cardPullRequest.test.tsx` e as fixtures que o typecheck apontar.
7. `feat(internationalization): add pull request preview copy`: `boards.ts`.
8. `docs(board): document the deployments permission for previews`: `docs/board/ACCESS.md`, `kit/README.md`.
9. `docs(features): pr-preview-link`.

O commit 6 depende das chaves do 7 para compilar o tipo do dicionário. Se o typecheck do app falhar no commit
6 isolado, junte o 7 antes dele (i18n antes do app), mantendo commits separados.

Env nova: nenhuma.

## Decisões tomadas sem você

| # | Decisão | Regra | Tipo |
|---|---------|-------|------|
| D1 | O card acha a PR pelo `deployment.sha` igual à cabeça de uma PR aberta, pelo mesmo `openPullRequestNumbersAt` do `status`. Não casa por `deployment.ref`, que pode ser sha, branch ou tag. | repo_pattern | técnica |
| D2 | Um preview por ambiente, no máximo 5 guardados. O card mostra 1 como "Preview", 2 pelos nomes e "+N" acima de 2; o detalhe lista todos. | least_impact | produto |
| D3 | Link só `http:`/`https:`, até 2048 caracteres, validado ao gravar e ao ler; sem link válido, mostra o ambiente sem link. | least_impact | técnica |
| D4 | Só o webhook alimenta o preview; "Sincronizar agora" e a leitura do board não chamam a API de deployments. A sincronização só esconde o preview de uma cabeça velha. | least_impact | técnica |
| D5 | `inactive` remove o ambiente; evento com `(deploymentId, statusId)` menor que o guardado é ignorado, para entrega fora de ordem não regredir o estado. | least_impact | técnica |
| D6 | Estados na tela: "Em andamento" (`pending`, `queued`, `in_progress`), "Pronto" (`success`), "Falhou" (`failure`, `error`). Título da seção "Preview". | repo_pattern | produto |
| D7 | Preview só com a PR aberta: no card em Aguardando PR e na seção do detalhe. Visão Lista não muda. | spec | produto |
| D8 | O preview não entra nos checks, não pesa no merge e não dispara o `/fix-checks`. Um deploy que falha e também publica commit status continua aparecendo nos checks como hoje. | least_impact | técnica |
| D9 | Sem filtro de `production_environment`: o casamento pela cabeça de PR aberta já deixa o deploy da base de fora. | least_impact | técnica |
| D10 | Script `github-webhook` do emulador ganha `preview-pending`, `preview-success` e `preview-failure`, para o `/test` produzir cada estado sem GitHub App. | repo_pattern | técnica |

## Perguntas em aberto

Nenhuma bloqueia. As decisões de produto (D2, D6 e D7) ficam marcadas para revisão no board.

## Riscos

- R1: O `deployment_status` do sha novo pode chegar antes do `synchronize` da PR. O card ainda tem a cabeça
  velha, o evento não casa e é descartado (responde `handled: false`). Os status seguintes do mesmo deploy
  casam; só o primeiro `pending` costuma se perder. É o mesmo comportamento do `status` hoje.
- R2: Cada status lê todos os cards do board (`listByBoard`). Uma PR com 3 ambientes e 3 status por deploy dá
  9 leituras de lista por push. Num board pessoal é aceitável; se o orçamento de leitura apertar, o caminho é o
  mesmo que o `status` precisaria.
- R3: O formato do payload foi conferido no schema REST do lockfile, não na página de webhooks. Se um provedor
  mandar `deployment.environment` vazio, o schema recusa com 400 e o GitHub mostra a falha no histórico de
  entregas do App.
- R4: Preview protegido por senha do provedor abre a tela de login dele.

## Pendências de infra

- GitHub App do board: assinar o evento `Deployment status`.
- GitHub App do board: dar a permissão `Deployments: Read-only` e aceitar a mudança de permissão em cada instalação.
- Repositório com preview (Vercel, Netlify, Cloudflare Pages) precisa ter a integração do provedor com o GitHub publicando deployments.
