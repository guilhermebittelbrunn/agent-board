# Plano: arquivos alterados da branch no detalhe do card

Spec de origem: [`specs/features/card-branch-changes.md`](../../../../specs/features/card-branch-changes.md) (aprovada no
board). Branch: `feat/card-branch-changes`. O problema, a evidência e o corte de MVP vêm da spec e não são
rediscutidos aqui; este plano trata do como.

## Etapa 1: análise

### 1. Contexto

**Resumo.** O detalhe do card ganha uma seção "Mudanças", recolhida, que ao abrir lê no GitHub o que a branch do
card mudou em relação à base: `+A −D`, número de arquivos e a lista de arquivos com status e +/- de cada um, com link
para o GitHub. O resultado fica guardado pela sha da cabeça.

**Objetivo.** Quem decide o merge pelo board vê o tamanho e o alcance da mudança sem sair do board.

**Fora de escopo** (da spec): diff linha a linha (`patch`), comentário por linha, alerta de caminho sensível,
mudança por etapa e selo `+A −D` no card fechado do quadro. Também fica de fora qualquer leitura automática: a seção
só chama a API quando alguém a abre.

**Corte de MVP.** Uma rota de leitura, um documento de cache por card, uma seção no detalhe. Sem botão de atualizar
(a reabertura depois de 1 minuto já relê; ver §5), sem prefetch no servidor, sem webhook de `push`.

**Apps impactados.** `packages/kanban-contract` (tipo do resumo), `packages/sdk` (método novo em `boardCard`),
`apps/api` (cliente GitHub, cache, rota), `apps/app` (hook e seção), `packages/internationalization` (textos da
seção). Nenhum código de erro novo (§4.4).

**Papel no board.** Capacidade `view`: qualquer papel efetivo vê, `viewer` incluso (`canViewBoard` devolve `true`
para todo papel não nulo, `packages/kanban-contract/src/roles.ts:43-45`). Quem não tem acesso ao board recebe 404 do
`requireBoardApi` antes do handler (`apps/api/app/(guards)/board.ts:24-53`).

**Dependências externas.** GitHub REST pela instalação do App. O App já tem `Contents: read` e `Pull requests: read`
(`docs/board/ACCESS.md`, citado na spec). Nenhuma variável de ambiente nova.

**Genérico ou específico.** Específico do board: o tipo vai no `@repo/kanban-contract` (regra 12), o resto nos apps.

### 1.1 Fontes

Única fonte: a spec. Links externos da spec (Claude Code na web, Codex, docs do GitHub) são evidência de mercado e
referência da API, já resumidos lá. Não há print nem Figma. A tela do card no desenho é `CardPr`
(`docs/board/SCREENS.md:31`); ela não tem a seção, então o layout segue os painéis vizinhos do detalhe.

### 1.2 O que a spec afirma e o que o código mostra

| Afirmação da spec | Código hoje | Consequência no plano |
|---|---|---|
| `compareBehindBy` chama o compare com `per_page=1` e lê só `behind_by` | Confere: `github-rest-client.ts:531-540`, schema em `:98` | Método novo no cliente; o `compareBehindBy` fica como está (é usado pelo sync da PR, `pull-request-sync.ts:71-74`) |
| `getPullRequest` lê a PR, que traz `additions`/`deletions`/`changed_files` | Confere: `:500-509`; o `pullRequestSchema` (`:80-96`) não lê esses campos | Método novo só para os totais, sem mexer em `GithubPullRequest` (que tem fixtures em vários testes) |
| A branch aparece como texto | Confere: `CardDetailClient.tsx:166-176` (cabeçalho) e `:243-249` (painel Detalhes) | A seção nova entra na coluna principal, depois de `CardPullRequest` (`:479-483`) |
| O painel da PR mostra "{count} commits" | Confere: `CardPullRequest.tsx` monta `copy.commitsOne/commitsOther` em `PullRequestDetails` | Sem mudança no painel da PR |
| "O resultado fica guardado pela sha da cabeça" | O board só conhece a sha da cabeça quando há PR: `CardPullRequest.headSha` (`packages/kanban-contract/src/pullRequest.ts`, tipo `CardPullRequest`), mantida pelo webhook `synchronize` e pelo sync. Antes da PR, o card guarda só `branch` (`packages/sdk/src/types/board/card.ts`, `CardDTO.branch`); o board não recebe webhook de `push` | Ver decisão D1: com PR, o cache é pela sha conhecida e a segunda abertura não chama o GitHub; sem PR, a segunda abertura faz uma requisição condicional que o GitHub responde com 304 |
| "Com PR mergeada, a leitura usa a PR" | O `mergeMethod` padrão do `board.yml` é `merge` (`packages/kanban-contract/src/boardConfig.ts:104`). Depois de um merge commit, a cabeça vira ancestral da base e `base...headSha` volta vazio | PR mergeada sem cache lê `/pulls/{n}/files` e os totais da PR (D3) |
| O compare traz até 300 arquivos e não traz totais agregados | Confere com a doc do GitHub citada na spec | Totais exatos acima de 300 só existem com PR (D4) |

### 2. Dados (Firestore)

#### 2.1 Coleção

Coleção nova **`cardBranchChanges`**, um documento por card com **id = id do card**. Segue o padrão do
`runSession`, que usa o id da execução como id do documento (`apps/api/(shared)/repositories/run-session.repository.ts:22-25`
e `:101-107`). Por que não um campo no próprio card: o poll do card lê o documento do card, e a spec exige que o poll
não leia nada por causa da seção. Uma lista de até 300 arquivos dentro do card também iria em toda leitura da lista
do board.

| Campo | Tipo | Default | `null`? | Por quê |
|---|---|---|---|---|
| `boardId` | string | (obrigatório) | não | Escopo: a rota confere contra `ctx.board.id`, como a rota da sessão confere `session.boardId` |
| `cardId` | string | id do doc | não | Rastreio |
| `base` | string | (obrigatório) | não | Ref comparada (`pullRequest.baseRef` ou `config.baseBranch`); mudou a base, o cache não vale |
| `head` | string | (obrigatório) | não | O que foi pedido ao GitHub: nome da branch (sem PR) ou sha (com PR) |
| `headSha` | string | (obrigatório) | não | Chave do cache e a sha mostrada na tela |
| `etag` | string | `null` | sim | ETag do compare por nome de branch, para a requisição condicional; `null` quando a leitura foi por sha ou pela PR |
| `source` | `"compare"` \| `"pull_request"` | (obrigatório) | não | De onde veio a lista |
| `additions` · `deletions` · `changedFiles` | number | (obrigatório) | não | Totais |
| `totalsExact` | boolean | `true` | não | `false` quando o GitHub cortou a lista e não havia PR para dar os totais |
| `truncated` | boolean | `false` | não | A lista tem menos arquivos do que a branch mudou |
| `files` | `BranchChangedFile[]` | `[]` | não | Até 300 itens: `path`, `previousPath`, `status`, `additions`, `deletions`. Sem `patch` |
| `createdAt` · `updatedAt` · `deletedAt` | instante | carimbados | `deletedAt` sim | Padrão do repositório |

Sem `userId`: o recurso é do board (o escopo vem do card, resolvido depois do guard).

**Tamanho.** 300 arquivos com caminhos comuns (até ~200 caracteres) ficam bem abaixo de 1 MiB. Como caminho de
arquivo é dado do repositório e não tem teto prático, o repositório não grava quando `JSON.stringify(files).length`
passa de `MAX_CACHED_FILES_BYTES = 800_000`: a resposta sai normalmente e a próxima abertura lê de novo. O caso é
patológico e o log `branch-changes-not-cached` registra.

#### 2.2 Consultas

Só `findById(cardId)` e `set` por id. Nenhuma consulta com filtro, nenhum índice novo, nenhuma paginação.

#### 2.3 Dados existentes e regras

Coleção nova: não há documento antigo nem backfill. `firestore.rules` já nega tudo ao cliente (`firestore.rules:32-33`);
só a API lê e escreve. Não há cascata de exclusão de card no repositório (nenhum `purge` por card hoje); o documento
de um card apagado fica órfão e sem leitor, como o `runSession`.

### 3. Contrato

**`@repo/kanban-contract`**, arquivo novo `src/branchChanges.ts`, exportado em `src/index.ts`:

- `MAX_BRANCH_CHANGED_FILES = 300`;
- `BRANCH_FILE_STATUSES = ["added", "modified", "removed", "renamed"] as const` e `BranchFileStatus`;
- `BranchChangedFile` e `BranchChangesSummary` (escritos na §10.1).

**`@repo/sdk`**: `CardBranchChangesDTO` em `src/types/board/card.ts` e o método `findBranchChanges(boardId, slug)` em
`BoardCardActions` (`src/actions/boardCard/action.ts`), ao lado de `findSpec` (`:98-108`). A classe já está registrada
no `Client`. O nome `CardChangesDTO` já existe (`card.ts:160`, lista incremental de cards), por isso o tipo novo é
`CardBranchChangesDTO`.

**Quem quebra.** Ninguém: tudo é aditivo.

### 4. API

#### 4.1 Rota e guard

`GET /boards/{id}/cards/{slug}/branch-changes`, `requireBoardApi<CardRouteParams>("view", …)`. Mesmo formato da rota da
spec (`apps/api/app/(routes)/boards/[id]/cards/[slug]/spec/route.ts`), que também lê o GitHub a cada chamada:
`cardRepository.findBySlug` → 404 `CARD_NOT_FOUND`; `getGithubClient()` nulo → `githubAppNotConfiguredResponse()`;
`GithubApiError` → `githubErrorResponse(error)`.

O nome `branch-changes` evita confusão com a leitura incremental de cards.

#### 4.2 Validação

Sem corpo e sem query string. O `slug` passa pelo `findBySlug`, que escopa pelo board.

#### 4.3 Lógica de leitura (`readCardBranchChanges`)

Arquivo novo `apps/api/(shared)/lib/branch-changes/branch-changes-read.ts`. Recebe `board`, `card` e `client`; devolve
`CardBranchChangesDTO` ou lança `GithubApiError`.

```
base = card.pullRequest?.baseRef ?? board.config.baseBranch
pr   = card.pullRequest  (com headSha não nulo)

sem pr e sem card.branch → { status: "missing" }                      0 chamadas ao GitHub

cached = cardBranchChangesRepository.findByCardId(card.id)            1 leitura no Firestore
         (descartado se cached.boardId !== board.id)

com pr:
  cached.headSha === pr.headSha && cached.base === base → cached      0 chamadas
  pr.state === "merged" → leitura pela PR (D3)                        2 a 4 chamadas, uma vez por card
  senão → compareChanges(base, pr.headSha, etag = null)               1 chamada
          lista cortada → getPullRequestDiffStats(pr.number)          +1, só acima de 300 arquivos

sem pr (só branch):
  etag = cached?.head === card.branch && cached.base === base ? cached.etag : null
  compareChanges(base, card.branch, etag)                             1 requisição
    not_modified → cached                                             (304, fora da cota primária)
    missing      → { status: "missing" }                              (branch não está no GitHub)
    ok           → salva e devolve

toda leitura nova: cardBranchChangesRepository.save(card.id, record)  1 escrita
```

**Quantas chamadas cada abertura faz** (o sinal de pronto da spec):

| Situação | 1ª abertura | 2ª abertura, sem commit novo |
|---|---|---|
| Card com PR aberta ou fechada | 1 compare (+1 se passar de 300 arquivos) | **0** (cache pela `pullRequest.headSha`) |
| Card com PR mergeada, nunca aberto antes do merge | 2 a 4 (totais + até 3 páginas de arquivos) | **0** |
| Card com PR mergeada, aberto antes na mesma sha | 0 | 0 |
| Card sem PR (Executando, Revisando, Testando) | 1 compare | **1 requisição condicional**, respondida com 304, que não conta na cota primária da instalação |
| Mesma pessoa reabre a seção em menos de 1 minuto | (n/a) | 0 requisições à API: o React Query serve do cache (`STALE_TIME_MS = 60_000`, `apps/app/shared/providers/QueryProvider.tsx:12`) |

O caso sem PR diverge da letra do sinal ("uma chamada, não duas"); ver D1.

**Mapeamento de status do GitHub** (função pura no mesmo arquivo):

| GitHub | Contrato |
|---|---|
| `added`, `copied` | `added` |
| `modified`, `changed`, `unchanged` | `modified` |
| `removed` | `removed` |
| `renamed` | `renamed` (com `previousPath` de `previous_filename`) |
| qualquer outro | `modified` |

**Totais.** Sem corte, são a soma dos arquivos. Com corte e PR conhecida, vêm de `getPullRequestDiffStats` e
`totalsExact = true`. Com corte e sem PR, são a soma dos 300 listados, `changedFiles = 300`, `totalsExact = false`.
Corte = `files.length >= MAX_BRANCH_CHANGED_FILES` no compare (o GitHub não sinaliza o corte) e, na PR,
`changed_files > files.length`.

**Sha da cabeça no compare por nome.** Sem parâmetro de paginação, o último item de `commits` é o commit mais recente
da comparação (doc do compare citada na spec). `headSha = commits.at(-1)?.sha ?? merge_base_commit.sha`. O compare
sai sem `per_page` justamente para isso: com paginação, a ordem dos commits deixa de garantir a cabeça.

**Links** (montados na resposta, nunca gravados, porque a PR pode surgir depois do cache):

- página: `pullRequest.url + "/files"` quando há PR; senão
  `https://github.com/{owner}/{name}/compare/{base}...{branch}` com cada segmento em `encodeURIComponent` e as barras
  preservadas (mesma regra de `githubFileUrl`, `boards/(components)/githubFileUrl.ts`);
- arquivo: página + `#diff-` + sha256 hexadecimal do caminho (`node:crypto`), a âncora que o GitHub usa na aba de
  arquivos da PR e na comparação. Se a âncora não existir, o GitHub abre a página no topo.

#### 4.4 Erros

Nenhum código novo. Os que a rota devolve já existem e já estão em `apiErrors`
(`packages/internationalization/translations/packages/shared/utils.ts:46-62`):

| Situação | `error.code` | Status |
|---|---|---|
| Card não existe no board | `CARD_NOT_FOUND` | 404 |
| Sem acesso ao board | (do guard) | 404 |
| App não configurado | `GITHUB_APP_NOT_CONFIGURED` | 503 |
| Cota do GitHub esgotada | `GITHUB_RATE_LIMITED` | 503 |
| GitHub fora, timeout, credencial recusada, diff grande demais para o GitHub gerar | `GITHUB_UNAVAILABLE` | 502 |
| 403/404 nas leituras da PR mergeada | `GITHUB_REPOSITORY_NOT_ACCESSIBLE` | 404 |

O 404 do compare **não** vira erro: quer dizer que a branch não está no GitHub (ainda não houve push, ou foi apagada)
e a resposta é `{ data: { status: "missing" } }`. O mesmo 404 também sai quando a instalação perdeu acesso ao
repositório; nesse caso o resto do board já acusa o problema, e a seção mostra "a branch não está no GitHub". A
tabela de respostas de erro fica em `apps/api/(shared)/lib/github/github-errors.ts`.

### 5. Front-end

**Tela · o que a branch do card mudou · estados: carregando, vazio (sem commits além da base), ausente (branch não
está no GitHub), erro, cheio, cheio cortado.**

- Componente novo `boards/(components)/CardBranchChanges.tsx` (`"use client"`), renderizado em `CardPageBody`
  depois de `CardPullRequest` (`CardDetailClient.tsx:479-483`).
- Aparece quando `card.branch !== null && card.lane !== "tasks"`. Rascunhos nunca chegam lá (`CardPageBody` devolve
  `SpecDraftDetail` antes, `:438-459`). Card de Concluído sem branch (`doneBySync`) não mostra.
- Estrutura: `Card` (mesma moldura de `CardPullRequest`, `className="gap-4 p-4"`) com `Collapsible` do design
  system fechado por padrão. O gatilho é a linha do título "Mudanças" com o chevron que gira, mesmo padrão de
  `CardArtifacts.tsx:221-236` e `BoardListView.tsx:351-392`. O `CollapsibleContent` só monta o filho quando aberto,
  então o hook dentro dele só dispara ao abrir. O `Accordion` de `CardRuns.tsx:125-147` usa o mesmo mecanismo para a
  sessão da execução.
- Conteúdo (`BranchChangesContent`, no mesmo arquivo) chama `useFindCardBranchChanges(board.id, card.slug)`:
  - carregando: três `Skeleton` de linha (como `RunSessionLog.tsx`);
  - erro: `LoadErrorState` com `handleClientError(new FormattedError(error, locale))` e um `Button` "Tentar de novo"
    (`variant="outline"`, `size="sm"`) que chama `refetch`;
  - `status: "missing"`: texto muted `changes.missing`;
  - `files.length === 0`: texto muted `changes.empty` com a base;
  - cheio: linha de resumo `+A −D · N arquivos · em {sha curta}` (`shortSha`, `boards/(components)/shortSha.ts`),
    aviso de corte quando `truncated`, lista `<ul>` e o link "Ver no GitHub".
- Cada item: rótulo de status em `Badge variant="outline"` com o texto do dicionário; caminho em `font-mono text-xs
  break-all`, `translate="no"`, dentro de um `<a target="_blank" rel="noreferrer noopener">`; renomeado mostra
  `previousPath → path`; `+a` em `text-success` e `−d` em `text-destructive`, `tabular-nums`. Os números levam
  `aria-label` do dicionário ("{additions} linhas adicionadas, {deletions} removidas"). Nome de arquivo sai como
  texto do React, nunca como HTML.
- Componentes reutilizados do `@repo/design-system`: `Card`, `Collapsible`/`CollapsibleTrigger`/`CollapsibleContent`,
  `Badge`, `Button`, `Skeleton`; do app: `LoadErrorState`.
- Direção visual: a da [`design-overhaul`](../../design-overhaul/spec.md), sem tema, paleta, fonte ou acento novos.
  Sem referência visual da Uizze nesta análise. A única animação é o chevron do `Collapsible`, já usada no repo; não
  há motion novo para auditar.

**Dados.**

- `queryKeys.boards.cardBranchChanges(id, slug) = [...queryKeys.boards.all, "branchChanges", id, slug]`. A chave fica
  **fora** do prefixo `queryKeys.boards.cards(id)` de propósito: as mutações do card invalidam esse prefixo
  (`useBoardCardCrud.tsx:96`, `:228`, `:242`, `:262`, `:277`, `:290`), e com a seção aberta cada mover ou disparar
  geraria uma leitura no GitHub.
- Hook novo `boards/(hooks)/useFindCardBranchChanges.tsx` com `findCardBranchChanges` no mesmo arquivo, no molde de
  `useFindCardSpecBySlug.tsx`: `useAuthorizedQuery`, `enabled: Boolean(boardId && slug)`, `retry: false` (precedente
  em `useFindCardArtifact.tsx:41`; o padrão do app é 1 retry, `QueryProvider.tsx:14`, e um erro de cota repetido só
  gasta mais cota). Devolve `{ data, isLoading, error, refetch, isFetching }`.
- Sem prefetch RSC: a seção começa recolhida e a leitura vai ao GitHub, como a da spec ("never prefetched on the
  server", `useFindCardSpecBySlug.tsx:5`).

**i18n** (bloco `cardDetail.changes`, §10.5). Nenhuma chave nova em `apiErrors`.

### 6. Autorização e segurança

- Guard `requireBoardApi("view")` na API; a UI não esconde a seção por papel.
- Escopo: o card vem de `findBySlug(ctx.board.id, slug)`; o cache é lido pelo id desse card e descartado se
  `boardId` não bate.
- Token da instalação só no servidor (`installationAuth`, `github-rest-client.ts:331-334`). O DTO não carrega token,
  ETag nem `patch`: o schema Zod do compare lê só os campos da tabela da §2.1 e descarta o resto da resposta.
- Nomes de arquivo são dados do repositório: texto puro na tela, `encodeURIComponent` por segmento no link.
- `firestore.rules` sem mudança. Rate limit da API sem mudança: a leitura sob demanda e o cache mantêm o volume perto
  do número de aberturas.

### 7. Testes

Todos no nível unitário. Nada precisa de emulador: a lógica nova não depende de índice nem de regra do Firestore.

| Nível | Arquivo | O que prova |
|---|---|---|
| Cliente GitHub (fetch mockado) | `apps/api/__tests__/githubRestClient.test.ts` (estender) | `compareChanges`: URL sem `per_page`, envia `If-None-Match` quando há ETag, 304 → `not_modified`, 404 → `missing`, 200 → arquivos sem `patch` e `headSha` do último commit (e do `merge_base_commit` com `commits` vazio); `listPullRequestFiles` para em 3 páginas e marca o corte; `getPullRequestDiffStats` lê os três números |
| Lógica de leitura (cliente e repositório mockados) | `apps/api/__tests__/branchChangesRead.test.ts` (novo) | Contagem de chamadas da tabela da §4.3, incluindo "duas aberturas com PR = 1 chamada ao GitHub"; base diferente invalida o cache; cache de outro board é ignorado; PR mergeada usa `/pulls/{n}/files`; corte com e sem PR; mapeamento de status; não grava acima de `MAX_CACHED_FILES_BYTES` |
| Mapper | `apps/api/__tests__/cardBranchChangesMapper.test.ts` (novo) | Documento sem campos opcionais vira registro válido; item de `files` com status desconhecido é descartado |
| Rota (guard, repositórios e cliente mockados, como `cardRunsRoutes.test.ts:97-143`) | `apps/api/__tests__/cardBranchChangesRoute.test.ts` (novo) | 200 com `ready` e links (PR → `/files`, sem PR → `/compare/...`, âncora `#diff-`); `missing` sem branch; 404 `CARD_NOT_FOUND`; 503 `GITHUB_APP_NOT_CONFIGURED`; 503 `GITHUB_RATE_LIMITED` e 502 `GITHUB_UNAVAILABLE` a partir de `GithubApiError` |
| Cliente falso | `apps/api/__tests__/githubFakeClient.test.ts` (estender) | As branches de QA da §8 devolvem os estados prometidos |
| Componente | `apps/app/__tests__/cardBranchChanges.test.tsx` (novo, no molde de `cardPullRequest.test.tsx`) | Fechado não chama `apiClient.boardCard.findBranchChanges`; abrir chama uma vez; estados vazio, ausente, erro (com "Tentar de novo"), cheio e cortado; card em Tarefas não renderiza a seção; nome de arquivo com `<b>` aparece como texto |

`apiErrorCodesTranslated.test.ts` continua verde porque não há código novo.

### 8. O que o `/test` vai percorrer

O emulador usa o cliente GitHub falso (`github-fake-client.ts`). O `/develop` acrescenta nele os métodos novos e
quatro branches reservadas, no padrão das `FAKE_PULL_REQUEST_*_BRANCH` (`:148-170`):

| Branch | Estado |
|---|---|
| qualquer outra | 4 arquivos, um de cada status, totais somados |
| `feat/qa-changes-empty` | sem commits além da base (`files: []`) |
| `feat/qa-changes-missing` | 404 → `missing` |
| `feat/qa-changes-many` | 300 arquivos com corte (sem PR: totais parciais) |
| `feat/qa-changes-error` | `GithubApiError("unavailable")` → 502 |

Com `branchPattern: feat/<slug>`, um card de slug `qa-changes-empty` cai na branch `feat/qa-changes-empty`.

Fluxos:

1. Card em uma etapa (ex.: Testando) com branch comum: a seção aparece recolhida; abrir mostra skeleton e depois
   `+A −D · 4 arquivos · em <sha>` e a lista; cada arquivo e "Ver no GitHub" apontam para `/compare/...`.
2. Card com PR (fluxo `pr-flow`, branch comum): os links apontam para `/pull/{n}/files`.
3. Estados vazio, ausente, cortado e erro pelas branches da tabela; no erro, "Tentar de novo" refaz a leitura.
4. Card em Tarefas: a seção não aparece.
5. Papel `viewer`: vê e abre a seção.
6. Reabrir a seção logo depois: não há nova requisição a `/branch-changes` na aba de rede.

Light, dark e mobile (lista com caminho longo quebrando sem rolagem horizontal). A rota com GitHub real (ETag, 304,
âncora `#diff-`) não é observável no emulador e entra como 🔒.

### 9. Critérios de aceite

# Critérios de Aceite (Checklist)

- [ ] **Seção recolhida e leitura sob demanda**
  No detalhe de um card fora de Tarefas e com branch, a seção "Mudanças" aparece fechada e nenhuma requisição a
  `/branch-changes` sai ao carregar a página nem a cada poll do card. Abrir a seção faz exatamente uma requisição;
  fechar e reabrir em menos de um minuto não faz outra.

- [ ] **Totais e lista batem com o GitHub**
  Aberta, a seção mostra `+A −D`, o número de arquivos e a sha curta da cabeça, e a lista traz cada arquivo com
  status (novo, alterado, removido, renomeado) e +/-. Para a mesma sha, os números batem com a comparação no GitHub.
  Arquivo renomeado mostra o caminho anterior e o novo.

- [ ] **Links para o GitHub**
  Com PR, "Ver no GitHub" e cada arquivo abrem `/pull/{n}/files`; sem PR, abrem `/compare/{base}...{branch}`. O
  link do arquivo leva a âncora `#diff-<sha256 do caminho>` e abre em nova aba com `rel="noreferrer noopener"`.

- [ ] **Cache pela sha da cabeça**
  Com PR, duas aberturas sem commit novo fazem uma chamada ao GitHub, não duas (teste unitário da leitura). Sem PR, a
  segunda abertura faz uma requisição condicional com `If-None-Match` e usa o cache quando o GitHub responde 304.
  Mudar a base ou a sha da cabeça invalida o cache.

- [ ] **PR mergeada**
  Depois do merge, com a branch apagada ou não, a leitura usa a PR (`/pulls/{n}/files` e os totais da PR) e mostra a
  mudança do card, e não a lista vazia que o compare daria depois de um merge commit. Se a seção já tinha sido aberta
  na mesma sha antes do merge, nenhuma chamada sai.

- [ ] **Acima de 300 arquivos**
  Com PR, a seção mostra os totais exatos da PR, lista 300 arquivos e avisa "Mostrando 300 de N arquivos". Sem PR,
  lista os 300 e avisa que os totais contam só esses; nos dois casos o aviso leva ao GitHub.

- [ ] **Estado vazio**
  Branch sem commits além da base mostra "Nenhuma mudança em relação a {base}." Branch que não está no GitHub (sem
  push ou apagada) e sem PR mostra o texto de branch ausente, sem erro e sem `error.code`.

- [ ] **Estado de erro**
  Cota esgotada responde 503 `GITHUB_RATE_LIMITED`; GitHub indisponível responde 502 `GITHUB_UNAVAILABLE`; a seção
  mostra o texto traduzido de `apiErrors` e o botão "Tentar de novo". O hook não repete a requisição sozinho
  (`retry: false`).

- [ ] **Autorização**
  Um `viewer` vê e abre a seção. Uma pessoa sem acesso ao board recebe 404 na rota. Slug de card de outro board ou
  inexistente responde 404 `CARD_NOT_FOUND`. Um documento de cache com `boardId` diferente é ignorado.

- [ ] **Visibilidade por coluna**
  Card em Tarefas não mostra a seção, mesmo que tenha branch de uma execução anterior. Rascunhos seguem com o layout
  próprio, sem a seção. Card concluído pelo sync, sem branch, não mostra a seção.

- [ ] **Conteúdo do repositório como dado**
  Nome de arquivo com marcação (ex.: `<img>.md`) aparece como texto. O DTO não traz `patch`, ETag nem token.

- [ ] **Tema e responsivo**
  Em light e dark, os números de +/- e os rótulos de status mantêm contraste legível. No celular, caminho longo quebra
  linha sem rolagem horizontal e o gatilho da seção tem área de toque de pelo menos 24 px.

## Etapa 2: blueprint técnico

### 10.1 Contrato

```ts
// packages/kanban-contract/src/branchChanges.ts
export const MAX_BRANCH_CHANGED_FILES = 300;

export const BRANCH_FILE_STATUSES = [
    "added",
    "modified",
    "removed",
    "renamed",
] as const;
export type BranchFileStatus = (typeof BRANCH_FILE_STATUSES)[number];

export type BranchChangedFile = {
    path: string;
    /** Set only for a rename. */
    previousPath: string | null;
    status: BranchFileStatus;
    additions: number;
    deletions: number;
};

/** What a card branch changed against the base, read from GitHub at one head. */
export type BranchChangesSummary = {
    base: string;
    headSha: string;
    additions: number;
    deletions: number;
    changedFiles: number;
    /** `false` when GitHub cut the list and no pull request gave the totals: they count only the listed files. */
    totalsExact: boolean;
    /** The list holds fewer files than the branch changed. */
    truncated: boolean;
    files: BranchChangedFile[];
};
```

```ts
// packages/sdk/src/types/board/card.ts
export type CardBranchChangedFileDTO = BranchChangedFile & { url: string };

/** `missing`: the branch is not on GitHub and there is no pull request to read. */
export type CardBranchChangesDTO =
    | { status: "missing"; base: string; branch: string | null }
    | (Omit<BranchChangesSummary, "files"> & {
          status: "ready";
          /** The pull request files tab, or the comparison while there is none. */
          url: string;
          files: CardBranchChangedFileDTO[];
      });
```

```ts
// packages/sdk/src/actions/boardCard/action.ts (ao lado de findSpec)
async findBranchChanges(boardId: string, slug: string): Promise<CardBranchChangesDTO> {
    const { data } = await this.client.request<Response<CardBranchChangesDTO>>({
        url: `${cardPath(boardId, slug)}/branch-changes`,
        method: "GET",
    });
    return data.data;
}
```

### 10.2 Cliente GitHub

```ts
// apps/api/(shared)/lib/github/github-client.ts
export type GithubChangedFile = {
    filename: string;
    previousFilename: string | null;
    status: string;
    additions: number;
    deletions: number;
};

export type GithubCompareResult =
    | { kind: "not_modified" }
    | { kind: "missing" }
    | { kind: "ok"; etag: string | null; headSha: string; files: GithubChangedFile[] };

// novos membros de GithubClient
compareChanges(repo: GithubRepositoryRef, base: string, head: string, etag: string | null): Promise<GithubCompareResult>;
listPullRequestFiles(repo: GithubRepositoryRef, number: number): Promise<{ files: GithubChangedFile[]; truncated: boolean }>;
getPullRequestDiffStats(repo: GithubRepositoryRef, number: number): Promise<{ additions: number; deletions: number; changedFiles: number }>;
```

Pseudo-diff em `github-rest-client.ts`:

```diff
     async function send(
         url: string,
         auth: Auth,
         method: "GET" | "POST" | "PUT" = "GET",
-        body?: unknown
+        body?: unknown,
+        extraHeaders: Record<string, string> = {}
     ): Promise<Response> {
 ...
                 headers: {
                     Accept: "application/vnd.github+json",
                     ...
+                    ...extraHeaders,
                 },

     async function paginate<T>(
         firstUrl: string,
         auth: () => Auth | Promise<Auth>,
-        readPage: (response: Response) => Promise<T[]>
+        readPage: (response: Response) => Promise<T[]>,
+        maxPages = MAX_PAGES
     ): Promise<T[]> {
```

```ts
const changedFileSchema = z.object({
    filename: z.string(),
    previous_filename: z.string().optional(),
    status: z.string(),
    additions: z.number().int().nonnegative(),
    deletions: z.number().int().nonnegative(),
});
const compareChangesSchema = z.object({
    merge_base_commit: z.object({ sha: z.string() }),
    commits: z.array(z.object({ sha: z.string() })),
    files: z.array(changedFileSchema).optional(),
});
const pullRequestStatsSchema = z.object({
    additions: z.number().int(),
    deletions: z.number().int(),
    changed_files: z.number().int(),
});

async compareChanges(repo, base, head, etag) {
    const response = await send(
        `${GITHUB_API_ORIGIN}${repositoryPath(repo)}/compare/${encodeRef(base)}...${encodeRef(head)}`,
        await installationAuth(repo.installationId),
        "GET",
        undefined,
        etag ? { "If-None-Match": etag } : {}
    );
    if (response.status === HTTP_STATUS.NOT_MODIFIED) return { kind: "not_modified" };
    if (response.status === HTTP_STATUS.NOT_FOUND) return { kind: "missing" };
    if (!response.ok) throw classify(response);
    const body = await readJson(response, compareChangesSchema);
    return {
        kind: "ok",
        etag: response.headers.get("etag"),
        headSha: body.commits.at(-1)?.sha ?? body.merge_base_commit.sha,
        files: (body.files ?? []).map(toChangedFile),
    };
},
```

- `encodeRef` é o próprio `encodeFilePath` (`:223-228`): codifica cada segmento e preserva as barras, e o compare
  aceita `feat/slug` com barra literal. A sha passa igual.
- `HTTP_STATUS.NOT_MODIFIED` não existe em `packages/shared/utils/helpers/httpStatus.ts`; acrescentar `NOT_MODIFIED: 304`
  (commit 0 da §10.7).
- `listPullRequestFiles`: `paginate(.../pulls/{n}/files?per_page=100, …, readPage, 3)`; `truncated` = havia próxima
  página depois da terceira. Para isso o `paginate` precisa devolver se parou com `url` restante; a forma mínima é um
  método irmão `paginateCapped` que devolve `{ items, truncated }`, sem mudar o retorno do `paginate` atual (usado por
  `listInstallationRepositories`). Na lógica de leitura o corte da PR vem de `changedFiles > files.length`, então o
  `truncated` do cliente é só informativo e pode ficar de fora se complicar.
- `getPullRequestDiffStats`: `GET /pulls/{n}` lido com `pullRequestStatsSchema`.
- `github-fake-client.ts`: os três métodos, com as branches de QA da §8. `compareChanges` responde `not_modified`
  quando recebe o ETag que ele mesmo emitiu (ex.: `"fake-<sha1 da branch>"`), para o caminho do 304 existir no
  emulador.

### 10.3 Persistência

```ts
// apps/api/(shared)/mappers/card-branch-changes.mapper.ts
export const CARD_BRANCH_CHANGES_TABLE = "cardBranchChanges";

/** The changes read for one card; the document id is the card id. */
export type CardBranchChangesRecord = BranchChangesSummary & {
    id: string;
    boardId: string;
    cardId: string;
    head: string;
    etag: string | null;
    source: "compare" | "pull_request";
    createdAt: string;
    updatedAt: string;
    deletedAt: string | null;
};
```

O mapper (`Mapper<Row, Record>`, molde de `run-session.mapper.ts`) normaliza datas com `normalizeFirestoreInstant`,
números com fallback 0, e filtra `files` com um `safeParse` de um schema Zod local (item com `status` fora de
`BRANCH_FILE_STATUSES` cai fora). `toPersistence` usa whitelist das chaves do registro.

```ts
// apps/api/(shared)/repositories/card-branch-changes.repository.ts
class CardBranchChangesRepository extends BaseRepository<CardBranchChangesRecord> {
    constructor() {
        super(db, CARD_BRANCH_CHANGES_TABLE, cardBranchChangesMapper);
    }

    findByCardId(cardId: string) {
        return this.findById(cardId);
    }

    /** Replaces the card's entry; skipped when the list would not fit a document. */
    async save(cardId: string, input: Omit<CardBranchChangesRecord, "id" | "createdAt" | "updatedAt" | "deletedAt">, now = new Date()): Promise<boolean> {
        if (JSON.stringify(input.files).length > MAX_CACHED_FILES_BYTES) {
            logEvent("github", "branch-changes-not-cached", { cardId, files: input.files.length });
            return false;
        }
        await this.db.collection(this.table).doc(cardId).set({
            ...this.mapper.toPersistence(input),
            createdAt: now,
            updatedAt: now,
            deletedAt: null,
        });
        return true;
    }
}
export const cardBranchChangesRepository = new CardBranchChangesRepository();
```

Exemplo de documento `cardBranchChanges/{cardId}`:

```json
{
  "boardId": "b1",
  "cardId": "c9",
  "base": "main",
  "head": "feat/card-branch-changes",
  "headSha": "4f2a9c1e0b...",
  "etag": "W/\"8d1c...\"",
  "source": "compare",
  "additions": 42,
  "deletions": 18,
  "changedFiles": 3,
  "totalsExact": true,
  "truncated": false,
  "files": [
    { "path": "apps/api/x.ts", "previousPath": null, "status": "added", "additions": 30, "deletions": 0 },
    { "path": "apps/app/y.tsx", "previousPath": null, "status": "modified", "additions": 12, "deletions": 6 },
    { "path": "docs/new.md", "previousPath": "docs/old.md", "status": "renamed", "additions": 0, "deletions": 12 }
  ],
  "createdAt": "<Timestamp>",
  "updatedAt": "<Timestamp>",
  "deletedAt": null
}
```

### 10.4 Rota

```ts
// apps/api/app/(routes)/boards/[id]/cards/[slug]/branch-changes/route.ts
type CardRouteParams = { id: string; slug: string };

/**
 * What the card branch changed against the base. Reads GitHub only when the stored entry is not
 * for the current head, so opening the section twice on the same head reads it once.
 */
export const GET = requireBoardApi<CardRouteParams>("view", async (_req, ctx) => {
    const card = await cardRepository.findBySlug(ctx.board.id, ctx.params.slug);
    if (!card) {
        return Response.json({ error: { code: "CARD_NOT_FOUND" } }, { status: HTTP_STATUS.NOT_FOUND });
    }
    const client = getGithubClient();
    if (!client) {
        return githubAppNotConfiguredResponse();
    }
    try {
        const data = await readCardBranchChanges({ board: ctx.board, card, client });
        return Response.json({ data });
    } catch (error) {
        const response = githubErrorResponse(error);
        if (!response) {
            throw error;
        }
        return response;
    }
});
```

Arquivos da lógica, em `apps/api/(shared)/lib/branch-changes/`:

- `branch-changes-read.ts`: `readCardBranchChanges` (fluxo da §4.3) e `branchFileStatusOf`;
- `branch-changes-present.ts`: `presentBranchChanges(record, board, card)` monta `url` da página e de cada arquivo
  (`createHash("sha256")`).

Resposta de exemplo (card sem PR):

```json
{
  "data": {
    "status": "ready",
    "base": "main",
    "headSha": "4f2a9c1e0b...",
    "additions": 42,
    "deletions": 18,
    "changedFiles": 3,
    "totalsExact": true,
    "truncated": false,
    "url": "https://github.com/acme/repo/compare/main...feat/card-branch-changes",
    "files": [
      {
        "path": "apps/api/x.ts",
        "previousPath": null,
        "status": "added",
        "additions": 30,
        "deletions": 0,
        "url": "https://github.com/acme/repo/compare/main...feat/card-branch-changes#diff-3b1f..."
      }
    ]
  }
}
```

Branch ausente: `{ "data": { "status": "missing", "base": "main", "branch": "feat/x" } }`.

### 10.5 Front

```
apps/app/shared/lib/queryKeys.ts                                         + cardBranchChanges(id, slug)
apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/
  (hooks)/useFindCardBranchChanges.tsx                                   novo (findCardBranchChanges + hook)
  (components)/CardBranchChanges.tsx                                     novo (seção + conteúdo)
  (pages)/[id]/cards/[slug]/CardDetailClient.tsx                         + <CardBranchChanges/> depois de <CardPullRequest/>
apps/app/__tests__/cardBranchChanges.test.tsx                            novo
```

```diff
             <CardPullRequest
                 board={board}
                 boardsDictionary={boardsDictionary}
                 card={card}
             />
+            <CardBranchChanges
+                board={board}
+                boardsDictionary={boardsDictionary}
+                card={card}
+            />
```

```ts
// useFindCardBranchChanges.tsx
export async function findCardBranchChanges(boardId: string | undefined, slug: string | undefined) {
    if (!(boardId && slug)) return;
    return await apiClient.boardCard.findBranchChanges(boardId, slug);
}

export function useFindCardBranchChanges(boardId: string | undefined, slug: string | undefined) {
    const { data, isLoading, isFetching, error, refetch } = useAuthorizedQuery({
        queryKey: queryKeys.boards.cardBranchChanges(boardId ?? "", slug ?? ""),
        queryFn: () => findCardBranchChanges(boardId, slug),
        enabled: Boolean(boardId && slug),
        retry: false,
    });
    return { data, isLoading, isFetching, error, refetch };
}
```

Não há formulário nem tabela: `HookForm*` e `Table` não se aplicam. A lista é curta por arquivo e sem busca; o
`Table` com `searchFields` fica para quando alguém pedir filtro.

### 10.6 i18n

Em `packages/internationalization/translations/apps/app/pages/common/boards.ts`, dentro de `cardDetail`:

```ts
changes: {
    title: "Mudanças",
    summary: "{files} arquivos · em {sha}",
    summaryOne: "1 arquivo · em {sha}",
    linesLabel: "{additions} linhas adicionadas, {deletions} removidas",
    openOnGithub: "Ver no GitHub",
    empty: "Nenhuma mudança em relação a {base}.",
    missing: "A branch ainda não está no GitHub. Ela aparece aqui depois do primeiro push.",
    truncatedExact: "Mostrando {shown} de {total} arquivos. Veja a lista completa no GitHub.",
    truncatedPartial: "A branch mudou mais de {shown} arquivos. A lista e os totais contam só os {shown} primeiros; veja tudo no GitHub.",
    retry: "Tentar de novo",
    renamedFrom: "{from} → {to}",
    statuses: {
        added: "Novo",
        modified: "Alterado",
        removed: "Removido",
        renamed: "Renomeado",
    },
},
```

Nenhuma entrada nova em `apiErrors`.

### 10.7 Ordem de implementação e commits

0. `feat(shared): add the not modified http status`
1. `feat(kanban-contract): add branch changes summary type`
2. `feat(sdk): read the changed files of a card branch`
3. `feat(api): read compare and pull request files from GitHub` (cliente REST, cliente falso, testes do cliente)
4. `feat(api): cache card branch changes by head sha` (mapper, repositório, lógica de leitura, testes)
5. `feat(api): add card branch changes route` (rota, apresentação dos links, teste da rota)
6. `feat(app): show the card branch changes section` (queryKeys, hook, componente, detalhe, teste)
7. `feat(internationalization): add card branch changes copy`
8. `docs(features): card-branch-changes`

### 10.8 Env e configuração

Nenhuma variável nova, nenhuma permissão nova no GitHub App, nenhum índice, nenhuma regra. O repositório importado
não precisa ajustar `board.yml` nem o kit.

## Decisões tomadas sem pergunta

| # | Decisão | Regra |
|---|---|---|
| D0 | Seção começa recolhida e carrega ao abrir; não aparece em Tarefas, aparece a partir da primeira etapa que fez push (`card.branch` e `lane !== "tasks"`). São as recomendações da própria spec | spec |
| D1 | Cache em documento por card (`cardBranchChanges/{cardId}`), fora do card, para o poll não ler. Com PR, a chave é `pullRequest.headSha` e a segunda abertura não chama o GitHub. Sem PR o board não conhece a sha (não há webhook de `push`), então a leitura vai por nome de branch com `If-None-Match`; a segunda abertura faz uma requisição que volta 304 e não conta na cota primária. A letra do sinal ("uma chamada, não duas") só vale integralmente com PR; a intenção dele, a cota, vale nos dois casos. Alternativa descartada: chave pela última execução do card (zero requisições, mas fica velha se alguém der push à mão) | least_impact |
| D2 | Compare sem `per_page`, para o último commit da resposta ser a cabeça | repo_pattern |
| D3 | PR mergeada sem cache lê `/pulls/{n}/files` (até 3 páginas de 100) e os totais da PR; o `mergeMethod` padrão é `merge` e o compare volta vazio depois do merge commit | spec |
| D4 | Acima de 300 arquivos: com PR, totais exatos da PR; sem PR, totais parciais com aviso explícito (o compare não traz totais) | least_impact |
| D5 | Links montados na API na hora da resposta; cada arquivo com âncora `#diff-<sha256>` | least_impact |
| D6 | Status do GitHub reduzidos aos 4 do contrato (`copied` → novo; `changed`/`unchanged` → alterado) | least_impact |
| D7 | Nenhum `error.code` novo; 404 do compare vira `status: "missing"` | repo_pattern |
| D8 | Chave do React Query fora do prefixo `cards(id)` e `retry: false` | repo_pattern |
| D9 | Sem prefetch no servidor e sem botão de atualizar | least_impact |

## Perguntas em aberto

Nenhuma que bloqueie o `/develop`. As duas perguntas da spec foram resolvidas pela recomendação dela (D0). A
divergência do sinal de pronto no card sem PR (D1) fica registrada para quem aprovar a entrega: se a regra tiver de
ser "zero requisições na segunda abertura" também sem PR, o caminho é guardar a sha da cabeça no fim de cada execução,
o que muda o contrato do `complete_stage` e sai do corte desta spec.

## Referências não lidas

Nenhuma. As páginas externas citadas na spec não foram reabertas; os comportamentos da API do GitHub usados aqui
(corte em 300 arquivos, último commit como cabeça sem paginação, 304 fora da cota primária, âncora `#diff-`) vêm da
documentação citada na spec ou do comportamento conhecido da API e devem ser conferidos pelo `/test` com GitHub real
(🔒 no emulador).
