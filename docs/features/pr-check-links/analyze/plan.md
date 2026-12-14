# Plano — Link de cada check da PR no card

- **Slug:** `pr-check-links`
- **Spec:** [`specs/features/pr-check-links.md`](../../../../specs/features/pr-check-links.md) (aprovada no board; o corte de MVP é decisão tomada)
- **Branch:** `feat/pr-check-links` (do board)
- **Execução:** modo board dentro de um ciclo; as decisões estão em [Decisões tomadas sem você](#decisões-tomadas-sem-você)

---

# Etapa 1 — Análise

## 1. Contexto da tarefa

O painel da PR no card lista cada check com nome e conclusão
(`CardPullRequest.tsx:216-235`), mas nenhuma linha leva a algum lugar. Quando o CI fica vermelho e o
`/fix-checks` desiste (cota, segredo ausente, deploy recusado), a pessoa precisa sair do board, achar a PR no
GitHub, abrir a aba de checks e procurar o job. Pelo celular, que é o caso do gate G3, isso é pior. O board já
recebe o endereço de origem de cada commit status (`target_url`) e o descarta
(`github-rest-client.ts:113-124`, `:565-581`).

**Objetivo:** cada check do painel abre a página dele (o log do job no GitHub ou a página do deploy), em nova
aba, só com `https`. O relatório que o board escreve na linha do tempo quando o `/fix-checks` não corrige nada
usa o mesmo link em cada check citado.

**Corte de MVP (da spec, sem mudança):**

1. Commit status leva ao `target_url`; suíte de GitHub App leva à página do check run da cabeça (o que falhou,
   quando houver falha; sem falha, o primeiro).
2. Check sem link conhecido aparece como hoje, sem link quebrado.
3. O link abre em nova aba e só aceita `https`; o título mostra o domínio.
4. No relatório do `/fix-checks` com checks não corrigíveis, cada check citado usa o mesmo link.

**Fora de escopo:** link de preview do deploy (`environment_url` de Deployments, que vira spec separada),
log do check dentro do board, rodar o check de novo pelo board, link por check run (fica um por suíte), e
mandar o link no `failedChecks` do `get_card`.

### 1.1 Fontes

- Spec `specs/features/pr-check-links.md`, lida por completo, com as duas perguntas em aberto já respondidas
  pelo orquestrador: a segunda fatia vira spec separada; uma suíte com vários runs ganha um link só, para o run
  que falhou ou, sem falha, para o primeiro.
- Documentação do GitHub citada na spec (statuses, check runs). Não houve referência visual: é uma mudança
  pequena numa tela existente.
- Precedente: [`pr-checks-autofix`](../../pr-checks-autofix/analyze/plan.md), que criou o `checksReport` e o
  relatório de checks não corrigíveis.

## 2. Apps impactados

| Área | Impacto |
|------|---------|
| `packages/kanban-contract` | `url?: string \| null` em `PullRequestCheck`; `checkLinkOf`, `checkLinkHost`, `findCheckLink`, `isFailureConclusion`; `commitStatusCheck` e o evento `commit_status` levam o link |
| `packages/sdk` | Nada. `CardPullRequestDTO` deriva de `CardPullRequest` (`packages/sdk/src/types/board/card.ts:64-77`) e herda o campo |
| `apps/api` | `listCheckRuns` novo no `GithubClient`; `target_url` lido no REST e no webhook `status`; `listHeadChecks` resolve o link das suítes com cache; mapper relê e revalida `url`; relatório de não corrigíveis vira markdown com link |
| `apps/app` | Nome do check vira link no painel da PR (com ícone, `title` com o domínio e `aria-label`) |
| `packages/internationalization` | Uma chave: `cardDetail.pullRequest.checks.open` |
| Comandos | `/fix-checks` (`.claude/commands/fix-checks.md` e `kit/.claude/commands/fix-checks.md`): uma frase pedindo para usar o `name` do `failedChecks` em `check` |

Nenhuma rota nova, nenhum guard novo. A leitura do card continua sob `requireBoardApi` com papel efetivo; o
link só aparece para quem já vê o card.

## 3. Dados (Firestore)

### 3.1 Documento

O snapshot da PR vive no documento do card, em `pullRequest.checks[]` (mapper em
`apps/api/(shared)/mappers/card.mapper.ts:383-402` na leitura e `:501-504` na escrita). Campo novo em cada
check:

| campo | tipo | default | significado |
|-------|------|---------|-------------|
| `url` | `string \| null`, opcional | ausente | **ausente**: link ainda não resolvido (check gravado antes desta feature, ou suíte que chegou pelo webhook `check_suite`). **`null`**: resolvido, sem link conhecido (status sem `target_url`, URL que não é `https`, suíte sem run na primeira página). **`string`**: URL `https` já normalizada por `checkLinkOf` |

A diferença entre ausente e `null` sustenta o cache da seção 4.3: uma suíte com `url: null` não provoca nova
chamada ao GitHub, e uma sem o campo provoca.

**Armadilha:** o Firestore deste repo não liga `ignoreUndefinedProperties` (busca sem resultado em `apps/` e
`packages/`). Um check com `url: undefined` explícito quebra a escrita. Todo ponto que monta check usa spread
condicional (`...(url === undefined ? {} : { url })`), nunca `url: undefined`.

### 3.2 Consultas e dados existentes

Nenhuma consulta nova e nenhum índice. Card antigo continua válido: o check sem `url` é lido como ausente, o
painel mostra o nome sem link e a próxima sincronização da PR resolve o link (uma escrita a mais por card, uma
vez). Sem migração.

## 4. Contrato e API

### 4.1 `@repo/kanban-contract` (`packages/kanban-contract/src/pullRequest.ts`)

- `PullRequestCheck` (`:44-51`) ganha `url?: string | null`.
- `checkLinkOf(value: unknown): string | null`: aceita string até 2048 caracteres que o `URL` parseia, com
  `protocol === "https:"`, sem usuário nem senha; devolve `url.href`. O resto vira `null`. Segue o
  precedente de `isAllowedExternalImageUrl` (`apps/api/(shared)/lib/photo-reference.ts:15-29`), sem a lista
  de hosts, porque o status pode vir de qualquer integração.
- `checkLinkHost(url: string | null | undefined): string | null`: `new URL(url).host` quando
  `checkLinkOf(url)` aceita; `null` fora disso. O app usa isso para o `title` e como segunda validação.
- `findCheckLink(checks, headSha, label): string | null`: entre os `headChecks` da cabeça, o primeiro cujo
  `name` ou `app` é igual a `label` (com `trim` e sem diferenciar maiúsculas) e que tenha `url` string.
- `isFailureConclusion(conclusion: string): boolean`: expõe o `FAILURE_CONCLUSIONS` (`:146-152`) para a API
  escolher o run que falhou sem duplicar a lista.
- `commitStatusCheck` (`:178-194`) recebe `url?: string | null` na entrada e sempre devolve
  `url: checkLinkOf(status.url)`. Status é sempre resolvido: ou tem link `https`, ou `null`.
- O evento `commit_status` (`:136-142`) ganha `url: string | null`. O `check_suite_completed` não muda: o
  webhook da suíte não traz URL de run, e o `withCheck` (`:196-205`) grava a suíte sem `url`, que a próxima
  leitura resolve.
- `pullRequestSnapshotChanged` (`:604-621`) já compara `JSON.stringify(checks)`, então um link novo conta como
  mudança e é gravado. Nada a mudar.

### 4.2 Cliente do GitHub

`apps/api/(shared)/lib/github/github-client.ts`:

```ts
export type GithubCheckSuite = {
    id: number;            // novo: liga o run à suíte
    app: string;
    name: string;
    conclusion: string;
    headSha: string;
    at: string;
};

export type GithubCommitStatus = {
    context: string;
    state: string;
    description: string | null;
    url: string | null;    // novo: target_url cru; quem valida é commitStatusCheck
    headSha: string;
    at: string;
};

export type GithubCheckRun = {
    id: number;
    suiteId: number | null;
    conclusion: string | null;
    url: string | null;    // html_url
};

listCheckRuns(repo: GithubRepositoryRef, sha: string): Promise<GithubCheckRun[]>;
```

`github-rest-client.ts`:

- `checkSuitesSchema` (`:100-111`) ganha `id: z.number().int()`; `listCheckSuites` (`:542-563`) devolve `id`.
- `commitStatusSchema` (`:113-124`) ganha `target_url: z.string().nullish()`; `listCommitStatuses`
  (`:565-581`) devolve `url: status.target_url ?? null`.
- `listCheckRuns` novo: `GET /repos/{o}/{r}/commits/{sha}/check-runs?per_page=100` (o filtro padrão do GitHub
  é `latest`), schema `{ check_runs: [{ id, conclusion?, html_url?, check_suite?: { id } | null }] }`, mesmo
  `send` + `installationAuth` + `classify` dos vizinhos. Lê só a primeira página.
- `github-fake-client.ts:465-495`: `listCheckSuites` devolve `id: 1`; `listCheckRuns` devolve um run da suíte
  1 com a mesma conclusão e `url: https://github.com/<owner>/<name>/actions/runs/1`. Com isso o painel no
  emulador mostra a "Fake CI" com link, que o `/test` percorre. `listCommitStatuses` continua `[]`, para não
  mudar a contagem de checks que os testes e o E2E esperam.

A permissão `Checks: read` que o App já tem cobre o endpoint de check runs (`docs/board/ACCESS.md`). Nenhuma
permissão nova.

### 4.3 Resolver o link da suíte sem gastar chamada a cada leitura

Hoje cada sincronização da PR faz `getPullRequest` + `compareBehindBy` + `listCheckSuites` +
`listCommitStatuses` (`pull-request-sync.ts:66-96`), no máximo a cada `PULL_REQUEST_SYNC_INTERVAL_MS` (60 s)
por card. Duas alternativas foram consideradas:

| opção | custo | por que sim / não |
|-------|-------|-------------------|
| Trocar `check-suites` por `check-runs` e derivar a conclusão da suíte dos runs | 0 chamada a mais | Muda a regra da conclusão que o merge e o `/fix-checks` usam, e quebra com mais de 100 runs. Risco alto para uma feature de link |
| Manter `check-suites` e chamar `check-runs` **só quando as suítes mudaram** | 1 chamada quando muda, 0 no estado parado | Escolhida. Uma chamada cobre todas as suítes da cabeça |

`listHeadChecks` (`pull-request-head-checks.ts:15-30`) passa a receber os checks guardados:

```ts
export async function listHeadChecks(
    client: GithubClient,
    repo: GithubRepositoryRef,
    sha: string,
    stored: PullRequestCheck[] = []
): Promise<PullRequestCheck[]>
```

1. Lê as suítes.
2. Compara com as suítes guardadas (`stored` sem `source: "status"`, na ordem): mesmo tamanho e, em cada
   posição, mesmos `app`, `name`, `conclusion` e `headSha`, com `url !== undefined` em todas. Se bater, copia
   os `url` guardados por posição e não chama o GitHub.
3. Se não bater e houver suíte, chama `listCheckRuns` uma vez. Para cada suíte, entre os runs com
   `suiteId === suite.id` ordenados por `id`, pega o primeiro com `isFailureConclusion(conclusion)`; sem
   falha, o primeiro. O link é `checkLinkOf(run.url)`; sem run, `null`.
4. Se `listCheckRuns` lançar `GithubApiError`, registra `logEvent("github", "pull-request-check-runs-read-failed", { code })`
   e devolve as suítes **sem** `url`. A leitura da PR não falha por causa do link, e a próxima tenta de novo.
   Erro que não é do GitHub continua subindo.
5. Mapeia cada suíte para `PullRequestCheck` campo a campo. Hoje o código espalha o objeto
   (`[...suites, ...]`), e o `id` novo vazaria para o documento.
6. Junta os statuses (`commitStatusCheck`, já com `url`), como hoje.

Chamadores:

- `pull-request-sync.ts:76-78` (`readSnapshot`): passa `pullRequest.checks` quando a cabeça guardada é a
  mesma; na adoção de PR, `[]`. `readSnapshot` ganha o parâmetro `stored`.
- `pull-request-checks.ts:32-58` (`readHeadChecks`) e `:244`: passa `card.pullRequest.checks`. O `claim`
  grava `fresh`, que já vem com os links.

### 4.4 Webhook `status`

- `statusEventSchema` (`apps/api/(shared)/validation/github-webhook.schema.ts:58-65`) ganha
  `target_url: z.string().nullish()`. Payload sem o campo continua válido.
- `parseStatus` (`pull-request-webhook.ts:203-226`) passa `url: status.target_url ?? null` no evento.
- `parseCheckSuite` (`:172-201`) não muda.

### 4.5 Leitura do documento (mapper)

`toCheck` (`card.mapper.ts:383-402`) lê `check.url`: string passa por `checkLinkOf` (o que não for `https`
vira `null`), `null` fica `null`, qualquer outra coisa omite o campo. Vale para suíte e para status. É a
validação na leitura, para dado gravado por versão antiga ou por escrita manual. A escrita (`:501-504`) espalha
o check e já leva o `url`.

### 4.6 Relatório do `/fix-checks` com checks não corrigíveis

O relatório é um update do board na linha do tempo, montado pela API:
`appendUnfixableChecks` (`orchestrator.ts:156-171`) chama `pullRequestEventText.checksUnfixable`
(`pull-request-events.ts:37-47`). A timeline renderiza esse markdown com o `SpecMarkdown`, que já abre link
web em nova aba com `rel="noreferrer noopener"` (`SpecMarkdown.tsx:139-176`). A menor mudança fica na API, sem
tocar no app:

- `checksUnfixable(number, items)` passa a receber `items` com `url: string | null` e escreve
  `- **[<check>](<url>)**: ...` quando há link, e `- **<check>**: ...` como hoje quando não há.
- O texto do link escapa `\`, `[` e `]`; o destino vai entre `<>` (o `href` normalizado pelo `URL` não tem
  espaço nem `<>`), para que `)` dentro da URL não corte o link.
- `appendUnfixableChecks` resolve cada item com
  `findCheckLink(card.pullRequest.checks, card.pullRequest.headSha, item.check)`.
- O `check` do `checksReport` é texto livre do agente. Para o cruzamento achar o check, o `/fix-checks` ganha
  uma frase no Passo 5: "em `check`, use o `name` do item de `failedChecks`, como veio". Sem casar, o check sai
  sem link, como hoje.

### 4.7 Erros

Nenhum `error.code` novo. A falha de leitura dos check runs é engolida com log (seção 4.3) e não chega ao
cliente.

## 5. Front-end (`apps/app`)

Tela · **painel da PR no detalhe do card** · estados: sem PR (não renderiza), checks vazios ("Nenhum check
concluído ainda" / "Sem checks"), lista com check com link, lista com check sem link. Componentes reaproveitados:
o `<a>` do título da PR no mesmo arquivo (`CardPullRequest.tsx:160-171`) como modelo de estilo, `ExternalLinkIcon`
do `lucide-react` (precedente em `BoardConfigFileCard.tsx:8,100`), `cn`, `fillMessage`.

Mudança em `CardPullRequest.tsx:216-235`, só no `<span>` do nome:

```tsx
const link = check.url ?? null;
const host = checkLinkHost(link);
// ...
{host === null || link === null ? (
    <span className="min-w-0 flex-1 truncate">{check.name}</span>
) : (
    <a
        aria-label={fillMessage(copy.checks.open, { name: check.name, host })}
        className="flex min-w-0 flex-1 items-center gap-1 rounded-xs underline-offset-2 hover:text-signal hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        href={link}
        rel="noreferrer noopener"
        target="_blank"
        title={host}
    >
        <span className="truncate">{check.name}</span>
        <ExternalLinkIcon aria-hidden className="size-3 shrink-0 text-muted-foreground" />
    </a>
)}
```

- O ícone sinaliza o link no celular, onde não há hover. Nenhuma cor, fonte ou token novo (a direção da
  `design-overhaul` continua travada). Nenhuma animação nova; o `transition` do hover é o mesmo do título.
- O ponto de conclusão e o texto da conclusão ficam fora do link, como hoje.
- Sem hook, sem `queryKey`, sem rota nova: o dado chega no `CardDTO` que a tela já busca.

## 6. i18n

Bloco `cardDetail.pullRequest.checks` em
`packages/internationalization/translations/apps/app/pages/common/boards.ts:1138-1160`:

```ts
open: "Abrir o check {name} em {host}",
```

Nenhuma entrada em `apiErrors`. O texto do relatório na timeline continua na API, em
`pull-request-events.ts`, como todo update do board.

## 7. Autorização e segurança

- **`target_url` é escrito por qualquer integração com acesso ao repositório.** Por isso o board aceita só
  `https` sem credencial na URL (`checkLinkOf`), em três pontos: na entrada (`commitStatusCheck` e a
  resolução da suíte), na leitura do documento (mapper) e na renderização (`checkLinkHost` devolve `null` e o
  nome fica sem link). `javascript:`, `data:`, `http:` e `https://user:pass@...` nunca viram `href`.
- O `title` mostra o domínio de destino, e o `aria-label` diz o domínio, para a pessoa saber aonde vai antes
  de clicar.
- `rel="noreferrer noopener"` + `target="_blank"`, o mesmo do link da PR.
- No relatório da timeline, o link sai do snapshot (já validado), nunca do texto do agente. Um agente que
  escreva markdown no `check` tem os colchetes escapados.
- Nada de segredo novo, nada sai da API além do que o card já mostrava. O papel efetivo segue resolvido no
  guard da leitura do card.

## 8. Testes (Vitest)

Todos no nível mais barato. Nenhum precisa de emulador.

| arquivo | nível | o que prova |
|---------|-------|-------------|
| `packages/kanban-contract/__tests__/pullRequest.test.ts` | unit | `checkLinkOf`: `https` aceito e normalizado; `http:`, `javascript:`, `data:`, relativo, vazio, não string, com usuário e senha, acima de 2048 → `null`. `checkLinkHost` devolve o host ou `null`. `findCheckLink` casa por `name` e por `app` sem diferenciar maiúsculas, ignora cabeça antiga e check sem `url`. `commitStatusCheck` com `url` válido, inválido e ausente (`null` nos dois últimos). `applyPullRequestEvent` com `commit_status` guarda o `url`; `check_suite_completed` grava sem `url` |
| `apps/api/__tests__/githubRestClient.test.ts` | unit (fetch mockado) | `listCheckSuites` devolve `id`; `listCommitStatuses` devolve `url` do `target_url` e `null` sem ele (ajustar o `toEqual` de `:712`); `listCheckRuns` lê `html_url`, `check_suite.id` e manda `per_page=100` |
| `apps/api/__tests__/pullRequestHeadChecks.test.ts` | unit (cliente mockado) | Suíte com falha aponta para o run que falhou; sem falha, para o primeiro por `id`; suíte sem run → `url: null`; suítes iguais às guardadas com `url` resolvido → `listCheckRuns` **não** é chamado; conclusão mudou → chamado uma vez; erro do GitHub em `listCheckRuns` → suítes sem `url` e sem lançar; o `id` da suíte não aparece no check |
| `apps/api/__tests__/pullRequestWebhook.test.ts` | unit | Payload `status` com `target_url` leva `url` ao evento; sem o campo continua válido |
| `apps/api/__tests__/cardMapper.test.ts` | unit | `toCheck` mantém `url` `https`, troca `http`/`javascript` por `null`, preserva `null` e omite quando ausente; a escrita não produz `url: undefined` |
| `apps/api/__tests__/orchestratorPullRequest.test.ts` (perto de `:535`) | unit | Relatório de não corrigíveis: check que casa com o snapshot sai como `**[ci](<https://...>)**`; check que não casa sai como hoje; colchete no nome é escapado |
| `apps/app/__tests__/cardPullRequest.test.tsx` | componente | Check com `url` `https` renderiza `<a>` com `href`, `target="_blank"`, `rel` contendo `noopener`, `title` com o host e o `aria-label` do dicionário; check com `url: null`, ausente ou `http:` renderiza o nome sem `<a>`; status (`source: "status"`) com link segue a mesma regra |

**Fixtures a ajustar** (todos montam um `GithubClient` à mão e passam a precisar de `listCheckRuns`):
`pullRequestSync.test.ts:33`, `pullRequestActions.test.ts:27`, `pullRequestChecks.test.ts:29`,
`pullRequestHeadChecks.test.ts:29`, `boardAccess.test.ts:105`. No `cardReadBudget.test.ts:563`, os checks do
card de teste vêm do fake sem `url`, então a primeira sincronização passa a escrever o link; se algum caso
espera "nenhuma escrita", o fixture precisa gravar os checks já resolvidos (via `listHeadChecks` do fake). A
regra é ajustar o fixture, nunca afrouxar a asserção de orçamento.

## 9. O que o `/test` vai percorrer

Ambiente: emulador + fake do GitHub (`pnpm emulators`, `pnpm seed`, `pnpm dev`).

1. **Painel da PR com check linkado.** Abrir um card na etapa de PR do board de exemplo (a PR do fake traz a
   suíte "Fake CI"). Esperado: o nome "Fake CI" é um link com ícone; o `href` começa com
   `https://github.com/`, `target="_blank"`, `rel` com `noopener`, `title="github.com"`, `aria-label`
   "Abrir o check Fake CI em github.com". O ponto e o texto "Passou" continuam ao lado, fora do link.
2. **Card antigo.** Um card cuja PR foi gravada antes desta versão mostra o nome sem link até a primeira
   sincronização; depois de "Verificar agora", o link aparece. Mede que nada quebra com o campo ausente.
3. **Temas e viewport.** Light, dark e mobile (390 px): o nome longo trunca com o ícone visível, o foco por
   teclado mostra o anel, o contraste do ícone `text-muted-foreground` é legível nos dois temas.
4. **Commit status com e sem link, URL não `https` e relatório na timeline:** cobertos pelos testes de
   componente e da API. O fake não publica commit status e a QA não consegue disparar `/fix-checks` contra o
   GitHub real no emulador. Marcar como 🔒 (observável só com repositório real), não como reprovação.

## 10. Critérios de aceite

# Critérios de Aceite (Checklist)

- [ ] **Suíte de GitHub App com link para o run da cabeça**
  Numa PR cuja suíte terminou em falha, o nome da suíte no painel abre a página do check run que falhou no
  GitHub. Sem falha (sucesso ou em andamento), abre o primeiro run da suíte por `id`. Uma suíte com vários
  runs mostra um link só.

- [ ] **Commit status com link para o `target_url`**
  Um commit status (por exemplo o deploy da Vercel) com `target_url` `https` mostra o nome como link para esse
  endereço, tanto quando chega pelo webhook `status` quanto pela sincronização da PR. O título do link mostra
  o domínio (`vercel.com`, por exemplo).

- [ ] **Check sem link conhecido aparece como antes**
  Status sem `target_url`, suíte sem run na primeira página de check runs, e check gravado antes desta versão
  aparecem só com o nome, sem `<a>`, sem ícone e sem erro no console. Um card antigo ganha o link na
  sincronização seguinte, sem migração.

- [ ] **Só `https`, em nova aba**
  `http:`, `javascript:`, `data:`, endereço relativo e URL com usuário ou senha nunca viram `href`: o check
  aparece sem link. A validação acontece na entrada, na leitura do documento e na renderização, então um valor
  inválido gravado à mão no Firestore também não vira link. Todo link abre com `target="_blank"` e
  `rel="noreferrer noopener"`.

- [ ] **Acessibilidade do link**
  O link tem `aria-label` "Abrir o check {nome} em {domínio}", `title` com o domínio e anel de foco visível
  por teclado. O ícone é `aria-hidden`. Nome longo trunca sem esconder o ícone, no mobile e no desktop, em
  light e dark.

- [ ] **Relatório do `/fix-checks` com o mesmo link**
  Quando uma execução `pr_checks` termina sem push e com checks não corrigíveis, o update do board na linha do
  tempo mostra cada check que casa (por `name` ou `app`, sem diferenciar maiúsculas) com um check da cabeça
  como link para o mesmo endereço do painel. Check que não casa, ou que não tem link, sai em negrito como
  hoje. Colchetes no nome do check são escapados e não quebram o markdown.

- [ ] **Custo de chamadas ao GitHub**
  Com as suítes da cabeça sem mudança e os links já resolvidos, a sincronização da PR não chama o endpoint de
  check runs. Quando uma suíte muda de conclusão, a cabeça muda ou uma suíte nova aparece, há uma chamada só,
  para todas as suítes.

- [ ] **Falha ao ler check runs não derruba a PR**
  Se o GitHub recusar a leitura de check runs (limite, permissão, 5xx), o painel continua mostrando as suítes
  com nome e conclusão, sem link, e a sincronização segue sem `error.code` novo. A próxima sincronização tenta
  de novo. O evento `pull-request-check-runs-read-failed` vai para o log com o código.

- [ ] **Antes × depois**
  Antes: nenhum check tinha link e o relatório trazia só o nome. Depois: o resumo dos checks, a regra de merge,
  a decisão do `/fix-checks` automático e a contagem de checks continuam iguais; só os links mudam.

---

# Etapa 2 — Blueprint técnico

## Contrato

```ts
// packages/kanban-contract/src/pullRequest.ts
export type PullRequestCheck = {
    app: string;
    name: string;
    conclusion: string;
    headSha: string;
    at: string;
    source?: PullRequestCheckSource;
    description?: string | null;
    /** Absent: not resolved yet. `null`: no known link. Always `https` when set. */
    url?: string | null;
};

const MAX_CHECK_URL_LENGTH = 2048;

export function checkLinkOf(value: unknown): string | null {
    if (typeof value !== "string" || value.length > MAX_CHECK_URL_LENGTH) {
        return null;
    }
    let url: URL;
    try {
        url = new URL(value);
    } catch {
        return null;
    }
    return url.protocol === "https:" && url.username === "" && url.password === ""
        ? url.href
        : null;
}

export function checkLinkHost(value: string | null | undefined): string | null {
    const link = checkLinkOf(value);
    return link === null ? null : new URL(link).host;
}

export function findCheckLink(
    checks: PullRequestCheck[],
    headSha: string | null,
    label: string
): string | null { /* headChecks + match name|app, case-insensitive */ }

export function isFailureConclusion(conclusion: string): boolean {
    return FAILURE_CONCLUSIONS.has(conclusion);
}

// evento
| { kind: "commit_status"; context: string; state: string; description: string | null;
    url: string | null; headSha: string; at: string }
```

## Exemplo de documento (card → `pullRequest.checks`)

```json
[
  { "app": "github-actions", "name": "GitHub Actions", "conclusion": "failure",
    "headSha": "a1b2c3", "at": "<Timestamp>",
    "url": "https://github.com/acme/app/actions/runs/123/job/456" },
  { "app": "Vercel – app", "name": "Vercel – app", "conclusion": "success",
    "headSha": "a1b2c3", "at": "<Timestamp>", "source": "status",
    "description": "Deployment has completed",
    "url": "https://vercel.com/acme/app/9xYz" },
  { "app": "codecov/patch", "name": "codecov/patch", "conclusion": "success",
    "headSha": "a1b2c3", "at": "<Timestamp>", "source": "status",
    "description": null, "url": null }
]
```

## Resposta do GitHub usada (check runs)

```json
{
  "total_count": 2,
  "check_runs": [
    { "id": 456, "conclusion": "failure", "html_url": "https://github.com/acme/app/actions/runs/123/job/456",
      "check_suite": { "id": 99 } },
    { "id": 457, "conclusion": "success", "html_url": "https://github.com/acme/app/actions/runs/123/job/457",
      "check_suite": { "id": 99 } }
  ]
}
```

## Relatório na timeline (exemplo)

```markdown
Nenhuma falha dos checks da PR #12 se corrige com código. A tentativa não contou e o card espera você.
- **[Vercel – app](<https://vercel.com/acme/app/9xYz>)**: limite de deploys atingido. O que fazer: esperar a cota ou subir o plano.
- **codecov**: token ausente. O que fazer: configurar CODECOV_TOKEN.
```

## Pseudo-diffs

```diff
// apps/api/(shared)/lib/pull-request/pull-request-head-checks.ts
-export async function listHeadChecks(client, repo, sha) {
+export async function listHeadChecks(client, repo, sha, stored = []) {
     const suites = await client.listCheckSuites(repo, sha);
+    const links = await suiteLinks(client, repo, sha, suites, stored);
     const statuses = await client.listCommitStatuses(repo, sha).catch(/* igual */);
-    return [...suites, ...statuses.map(commitStatusCheck)];
+    return [
+        ...suites.map((suite, index) => suiteCheck(suite, links[index])),
+        ...statuses.map(commitStatusCheck),
+    ];
 }
+
+// links[i]: string | null (resolvido) ou undefined (não resolvido; omitido no check)
+async function suiteLinks(...) { /* reaproveita stored ou 1x listCheckRuns; erro do GitHub → undefined */ }
+export function suiteRunLink(runs: GithubCheckRun[], suiteId: number): string | null { /* falha > primeiro */ }
+const suiteCheck = (suite, url) => ({
+    app: suite.app, name: suite.name, conclusion: suite.conclusion,
+    headSha: suite.headSha, at: suite.at,
+    ...(url === undefined ? {} : { url }),
+});
```

```diff
// apps/api/(shared)/lib/pull-request/pull-request-sync.ts (readSnapshot)
-    const checks = open ? await listHeadChecks(client, repo, remote.headSha) : null;
+    const checks = open ? await listHeadChecks(client, repo, remote.headSha, stored) : null;
// syncStoredPullRequest passa pullRequest.checks; a adoção passa []
```

```diff
// apps/api/(shared)/lib/pull-request/pull-request-checks.ts
-async function readHeadChecks(board, headSha) {
+async function readHeadChecks(board, headSha, stored: PullRequestCheck[]) {
-        const checks = await listHeadChecks(client, repoRef, headSha);
+        const checks = await listHeadChecks(client, repoRef, headSha, stored);
 ...
-    const fresh = await readHeadChecks(board, pullRequest.headSha);
+    const fresh = await readHeadChecks(board, pullRequest.headSha, pullRequest.checks);
```

```diff
// apps/api/(shared)/lib/pull-request/pull-request-events.ts
     checksUnfixable: (
         number: number,
-        items: { check: string; reason: string; action: string }[]
+        items: { check: string; reason: string; action: string; url: string | null }[]
     ) => [
         `Nenhuma falha ...`,
-        ...items.map((item) => `- **${item.check}**: ${item.reason}. O que fazer: ${item.action}.`),
+        ...items.map((item) => `- **${checkLabel(item)}**: ${item.reason}. O que fazer: ${item.action}.`),
     ].join("\n"),
+// checkLabel: url ? `[${escapeLinkText(check)}](<${url}>)` : check
```

```diff
// apps/api/(shared)/lib/orchestrator/orchestrator.ts (appendUnfixableChecks)
-        pullRequestEventText.checksUnfixable(card.pullRequest.number, report.unfixable)
+        pullRequestEventText.checksUnfixable(
+            card.pullRequest.number,
+            report.unfixable.map((item) => ({
+                ...item,
+                url: findCheckLink(card.pullRequest.checks, card.pullRequest.headSha, item.check),
+            }))
+        )
```

```diff
// apps/api/(shared)/mappers/card.mapper.ts (toCheck)
+    const url = check.url === null ? null : typeof check.url === "string" ? checkLinkOf(check.url) : undefined;
     return {
         app, name, conclusion, headSha, at,
         ...(check.source === "status" ? { source: "status" as const, description: textOrNull(check.description) } : {}),
+        ...(url === undefined ? {} : { url }),
     };
```

```diff
// .claude/commands/fix-checks.md e kit/.claude/commands/fix-checks.md (Passo 5)
-  `unfixable` pode ser `[]`. Cada item leva o nome do check, o motivo e o que a pessoa precisa fazer.
+  `unfixable` pode ser `[]`. Cada item leva o nome do check (em `check`, o `name` do item de `failedChecks`,
+  como veio), o motivo e o que a pessoa precisa fazer.
```

## Arquivos a tocar

| arquivo | mudança |
|---------|---------|
| `packages/kanban-contract/src/pullRequest.ts` | campo `url`, helpers, evento `commit_status`, `commitStatusCheck` |
| `packages/kanban-contract/__tests__/pullRequest.test.ts` | testes dos helpers e do evento |
| `apps/api/(shared)/lib/github/github-client.ts` | tipos e `listCheckRuns` |
| `apps/api/(shared)/lib/github/github-rest-client.ts` | `id` na suíte, `target_url`, `listCheckRuns` |
| `apps/api/(shared)/lib/github/github-fake-client.ts` | `id` na suíte, `listCheckRuns` |
| `apps/api/(shared)/lib/pull-request/pull-request-head-checks.ts` | resolução com cache |
| `apps/api/(shared)/lib/pull-request/pull-request-sync.ts` | passa os checks guardados |
| `apps/api/(shared)/lib/pull-request/pull-request-checks.ts` | passa os checks guardados |
| `apps/api/(shared)/validation/github-webhook.schema.ts` | `target_url` no `status` |
| `apps/api/(shared)/lib/pull-request/pull-request-webhook.ts` | `url` no evento `commit_status` |
| `apps/api/(shared)/mappers/card.mapper.ts` | `url` no `toCheck` |
| `apps/api/(shared)/lib/pull-request/pull-request-events.ts` | link no `checksUnfixable` |
| `apps/api/(shared)/lib/orchestrator/orchestrator.ts` | `findCheckLink` no `appendUnfixableChecks` |
| `apps/api/__tests__/*` (seção 8) | testes novos e fixtures com `listCheckRuns` |
| `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CardPullRequest.tsx` | link na linha do check |
| `apps/app/__tests__/cardPullRequest.test.tsx` | casos com e sem link |
| `packages/internationalization/translations/apps/app/pages/common/boards.ts` | `checks.open` |
| `.claude/commands/fix-checks.md`, `kit/.claude/commands/fix-checks.md` | uma frase no Passo 5 |

## Ordem de implementação e commits

1. `feat(kanban-contract): link field and https helpers for pull request checks` (contrato + testes).
2. `feat(api): read check run and commit status links from GitHub` (cliente REST, fake, tipos, testes do cliente).
3. `feat(api): resolve suite links only when the head suites change` (`listHeadChecks`, sync, checks automáticos, mapper, webhook, testes e fixtures).
4. `feat(api): link unfixable checks in the board update` (eventos, orquestrador, teste).
5. `feat(app): open each pull request check from the card panel` (componente + teste).
6. `feat(internationalization): check link label` (chave).
7. `docs(claude): name the failed check as get_card sends it in fix-checks` (os dois comandos).
8. `docs(features): pr-check-links` (artefatos).

## Env e configuração

Nenhuma variável nova, nenhuma permissão nova no GitHub App, nenhum índice. O endpoint de check runs usa a
`Checks: read` que o App já pede.

---

## Verificar no `/test`

- Painel da PR no emulador: "Fake CI" com link, `href` `https://github.com/...`, `target`, `rel`, `title` e
  `aria-label` exatos (seção 9, fluxo 1).
- Card gravado antes da feature ganha o link depois de "Verificar agora" (fluxo 2).
- Light, dark e mobile 390 px: truncamento com ícone, anel de foco, contraste do ícone (fluxo 3).
- Suíte de testes inteira verde, incluindo `cardReadBudget.test.ts` sem afrouxar asserção.
- 🔒 Status com e sem `target_url`, URL `http:` e relatório do `/fix-checks` com link: só observáveis com
  repositório real; cobertos por Vitest.

## Decisões tomadas sem você

| # | decisão | regra |
|---|---------|-------|
| 1 | A segunda fatia (link de preview do deploy via `environment_url`) fica fora deste plano e vira spec separada depois. (produto) | `spec` |
| 2 | Suíte com vários runs ganha um link só: o run que falhou ou, sem falha, o primeiro por `id`. (produto) | `spec` |
| 3 | O link da suíte usa `html_url` do check run (página do GitHub), não o `details_url` da integração. É o que a spec descreve ("página do check run") e sempre aponta para github.com. | `spec` |
| 4 | Check runs vêm de uma chamada por cabeça a `GET /commits/{sha}/check-runs?per_page=100`, feita só quando as suítes mudaram em relação ao guardado ou ainda não têm link resolvido. A conclusão da suíte continua vindo de `check-suites`. | `least_impact` |
| 5 | `url` ausente significa "não resolvido" e `null` significa "sem link"; é o que deixa o cache funcionar sem campo extra no documento. | `least_impact` |
| 6 | Falha ao ler check runs não derruba a sincronização: suítes ficam sem link, com log, e a próxima leitura tenta de novo. Nenhum `error.code` novo. | `repo_pattern` |
| 7 | Validação `https` (sem usuário e senha, até 2048 caracteres) num helper do `@repo/kanban-contract`, aplicada na entrada, no mapper e na renderização. | `repo_pattern` |
| 8 | O relatório do `/fix-checks` ganha o link na API, cruzando o nome citado com os checks da cabeça (por `name` ou `app`, sem diferenciar maiúsculas). O app não muda, porque a timeline já renderiza link markdown em nova aba. | `least_impact` |
| 9 | O `/fix-checks` ganha uma frase pedindo o `name` exato do `failedChecks` em `check`, nos dois arquivos do comando. Sem casar, o check sai sem link. | `least_impact` |
| 10 | O `failedChecks` do `get_card` não ganha o link; o agente segue usando `gh run list`/`gh run view`. | `least_impact` |
| 11 | No painel, o nome vira link com ícone `ExternalLinkIcon`, `title` com o domínio e `aria-label` "Abrir o check {name} em {host}". O ícone sinaliza o link no celular. (produto) | `repo_pattern` |
| 12 | O fake do GitHub ganha check run com link para a "Fake CI", mas continua sem commit status, para não mudar a contagem de checks que os testes e o E2E esperam. | `least_impact` |
| 13 | Só a primeira página de check runs (100) é lida; suíte cujo run não aparece nela fica sem link. | `least_impact` |

## Pendências de infra

Nenhuma.

## Perguntas em aberto

Nenhuma bloqueia. As decisões marcadas com "(produto)" aparecem no board em "Para revisar".
