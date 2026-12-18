# Revisão: board-repo-setup

Escopo: `git diff origin/main...HEAD` (32 commits, 122 arquivos) mais as correções desta revisão, que ficam no
working tree até o orquestrador commitar.

## Branch

`feat/board-repo-setup`, reutilizada. O board nomeou a branch no disparo e, em modo board, a revisão não renomeia
nem cria outra. A base `origin/main` já estava mesclada. O nome passou no regex de `.claude/rules/git-commits.md`
(`branch OK: feat/board-repo-setup`).

## Veredito

Aprovado com ressalvas. Nada bloqueia o fluxo de quem é admin: depois do merge, "Continuar para criar o board"
relê a detecção, ela volta `ready` e o wizard cai no fluxo de hoje, que já mostra as colunas
(`BoardColumnsPreview`), as regras (`BoardRulesSummary`) e o botão "Criar board". É o que o item "Passo 3" do corte
de MVP da spec pede ("resumo das colunas e das regras, e o botão que cria o board como hoje"), só que sem o rótulo
de passo 3 no indicador (`TOTAL_STEPS` continua 2).

O que falta em relação ao plano é a tela de quem é só maintain. Hoje essa pessoa prepara e faz o merge, e no fim vê
o erro `BOARD_IMPORT_FORBIDDEN` ("Só quem é admin no repositório do GitHub pode criar ou recarregar o board.") num
`LoadErrorState`. O fluxo termina com uma mensagem clara, mas sem o link para repassar a um admin. Esse estado veio
da resposta de escopo "maintain prepara, admin cria", não do texto do corte de MVP da spec. O critério de aceite 9
do plano ("o passo 3 pede um admin") vai falhar em parte no `/test`. Está em "Decisões em aberto".

A revisão achou e corrigiu um defeito que deixava o preparo inalcançável depois de recarregar a página (🔴 abaixo).

## Achados

### 🔴 Bloqueante

- `apps/app/.../boards/(components)/RepoSetupStep.tsx:87`: o id do preparo vivia só em `useState(null)`. Recarregar
  a página, fechar a aba ou voltar do GitHub no meio do preparo mostrava o formulário de novo, e "Abrir PR de
  preparo" respondia `REPO_SETUP_IN_PROGRESS` (409). Sem tela de andamento, ninguém chamava
  `GET /boards/setup/[id]`, e é essa rota que retoma a escrita depois do orçamento de 240 s e fecha a adaptação
  vencida. Um preparo em `writing` ou `adapting` ficava preso, e o repositório não podia ser preparado de novo pelo
  board. O plano (§5.2) pedia o passo a partir do servidor, nunca de estado local. Corrigido: a detecção devolve
  `setupId` e o passo abre o andamento.

### 🟡 Atenção

- `apps/app/.../boards/(pages)/new/NewBoardClient.tsx:250`: sem `BOARD_PRESET_REF`, ou com qualquer falha da
  detecção, o aviso `wizard.prepare.unavailable` ("aplique o kit no repositório...") aparecia também para
  repositório que já tem `board.yml`, em cima de uma prévia válida. O plano diz que sem a variável o wizard funciona
  como hoje. Corrigido: o aviso só aparece quando a prévia diz que o `board.yml` não existe.
- `apps/api/(shared)/lib/repo-setup/setup-sources.ts:73`: a árvore de cada skill é listada sem token
  (`api.github.com`, 60 pedidos por hora por IP). As cinco skills próprias listavam a mesma árvore do preset cinco
  vezes, e um 403 de limite virava `REPO_SETUP_SKILL_UNAVAILABLE` com o nome de uma skill. Corrigido: a listagem de
  uma tag ou commit fica em cache por instância, e 429 ou 403 com `x-ratelimit-remaining: 0` falha como
  `GITHUB_RATE_LIMITED`. Ainda são cerca de 21 listagens por preparo numa instância fria, o que cabe em duas ou três
  aberturas por hora por IP. Usar o token de instalação nessas leituras fica como decisão em aberto.
- `apps/api/(shared)/lib/repo-setup/repo-setup-target.ts:28`: cada `GET /boards/setup/[id]` refaz a verificação
  de acesso (instalação pelo JWT, `getRepository`, papel do colaborador, `linksFor`). O app faz polling a cada 3 s
  em `writing`, `adapting`, `checking` e `ready`, e a adaptação pode durar 45 min. Não alterei: o guard por papel é
  a proteção da rota. Vai para o `/test` medir o consumo da cota com uma aba aberta.
- Falta o estado "Admin precisa criar" e o passo 3 rotulado (ver Veredito e Decisões em aberto).
- `apps/api/(shared)/lib/repo-setup/setup-writer.ts:208`: a checagem de referências lê a árvore da branch e ignora
  `truncated`. Num repositório grande, uma skill própria pode faltar na resposta e virar `check_failed` sem motivo.
  Vai para o `/test`.

### 🟢 Sugestão / nit

- `apps/app/.../boards/(components)/RepoSetupProgress.tsx:64`: "Ver a PR no GitHub" era `Button` com
  `window.open`. Navegação é link. Corrigido para `<a>` com `buttonVariants`, `target="_blank"` e
  `rel="noopener noreferrer"`.
- `apps/api/(shared)/lib/repo-setup/setup-writer.ts:140`: `board.yml` inválido na escrita falha com
  `REPO_SETUP_ADAPTATION_FAILED`, que fala de adaptação. Na prática não acontece, porque a rota de abertura já valida
  o YAML. Não alterei: o código certo (`REPO_SETUP_CONFIG_INVALID`) não está em `REPO_SETUP_FAILURE_CODES`.
- `apps/app/.../boards/(components)/RepoSetupProgress.tsx:170`: `checkProblems` chega da API como texto em inglês
  (`... cites the skill ..., which does not exist`) e aparece como está. São diagnósticos com caminho de arquivo,
  não copy, mas fogem do "nada de texto de UI fora do dicionário".
- `apps/api/(shared)/lib/repo-setup/setup-writer.ts:233`: `availableSkills` inclui todos os nomes do lock, então a
  checagem nunca acusa skill de terceiro faltando. A escrita falha antes se uma delas não baixa, então hoje não há
  buraco, mas a checagem não confere isso por conta própria.
- `apps/api/(shared)/lib/repo-setup/setup-writer.ts:483`: sem cliente ou sem `BOARD_PRESET_REF`, o writer sai com o
  lease preso por 5 min e o status em `writing`.
- `apps/api/(shared)/mappers/repo-setup.mapper.ts:153`: `toPersistence` repassa as chaves sem whitelist. As escritas
  passam pelo repositório, não por ele.

### ✅ OK

- Rotas novas usam `requireSessionApi`, `RouteIdParamsContext` + `resolveIdFromContext`, validação Zod na borda e
  `{ error: { code } }` com `HTTP_STATUS`. O repositório e o `installationId` nunca vêm do corpo.
- Autorização no servidor: preparar exige maintain (`canPrepareRepository`); criar continua exigindo admin em
  `resolveImportTarget`. O id do preparo deriva do repositório, e qualquer maintain dele vê, refaz, faz o merge ou
  pula a adaptação, como o plano decidiu.
- Segurança (modo guidance da `security-audit`): o token do run de setup só alcança o próprio preparo
  (`setupToolScope`), só `complete_stage` e `post_update` são aceitos, e run fechado responde `ignored`. O claim só
  entrega o run ao dono (`triggeredBy.userId`), e o job passa por `isSafeJob` no runner, com `boardId` vazio aceito
  só para `setup`. A base entra nas branches protegidas do job. O webhook confere instalação e número da PR antes de
  mexer no preparo. Caminhos do manifesto passam por `isSafeRepoPath` e nomes de skill pelo regex. O comando de
  install do formulário só roda no runner de quem abriu o preparo. O token de instalação não sai da API.
- `bumpBoardInTransaction` ignora `boardId` vazio, então claim, prazo e uso-limite de um run `setup` não escrevem
  em `boards/`. O `finish` do runner só grava evento para `kind === "card"`.
- SDK: `RepoSetupActions` registrada no `Client`, erro propaga cru, tipos em `types/board/repoSetup.ts`.
- App: sem `fetch` cru, `useAuthorizedQuery`, `handleClientError` + `errorAlert`, `HookForm*` com `error`, sem
  string literal em JSX (busca por texto solto e `aria-label` literal sem resultado). Sem animação no diff, então a
  `review-animations` não se aplica.
- i18n: os códigos novos estão em `apiErrors` (o teste de cobertura passa).
- Comentários do diff não citam artefatos do fluxo.

## Correções aplicadas

| Arquivo | O que mudou |
|---------|-------------|
| `packages/sdk/src/types/board/repoSetup.ts` | `RepoSetupDetectionDTO.setupId: string \| null` |
| `apps/api/app/(routes)/boards/setup/detection/route.ts` | Lê o `repoSetup` do repositório junto com a detecção e devolve o id quando o status não é `merged` |
| `apps/api/(shared)/lib/repo-setup/setup-sources.ts` | Cache da listagem de árvore por `repo@ref`; limite do GitHub vira `GithubApiError("rate_limited")` |
| `apps/app/.../boards/(components)/RepoSetupStep.tsx` | Estado inicial do id vem de `detection.setupId`; enquanto o preparo carrega, não mostra o formulário |
| `apps/app/.../boards/(components)/RepoSetupProgress.tsx` | "Ver a PR no GitHub" passou a ser link |
| `apps/app/.../boards/(pages)/new/NewBoardClient.tsx` | Aviso `prepare.unavailable` só com `board.yml` ausente |
| `apps/app/__tests__/fixtures/repoSetupDetection.ts` | Fixture ganhou `setupId: null`, para o tipo novo |

Antes e depois da correção que muda comportamento (`RepoSetupStep.tsx`):

```tsx
// antes
const [setupId, setSetupId] = useState<string | null>(null);
// depois
const [setupId, setSetupId] = useState<string | null>(detection.setupId);
```

Com `setupId` preenchido, um preparo `failed` ou `closed` abre no andamento, onde "Tentar de novo" e "Voltar ao
preparo" já existem. Antes, reabrir sobrescrevia o documento e batia em `REPO_SETUP_BRANCH_EXISTS` se a branch já
tivesse sido criada.

## Raio de impacto

- `RepoSetupDetectionDTO` ganhou um campo obrigatório. Consumidores: `useRepoSetupDetection`, `RepoSetupStep`,
  `repoSetupModel.ts` e a fixture de teste do app. A rota de detecção agora também lê o Firestore.
- `RunKind` + `setup` e `RunTrigger` + `repo_setup` (`packages/kanban-contract/src/run.ts`): runners antigos não
  anunciam `setup` e não pegam o job. Todos os `switch`/`if` sobre `run.kind` em `apps/api`, `apps/app` e
  `apps/runner` foram conferidos: os ramos que não tratam `setup` caem em "não é card" sem efeito no board.
- `RunRecord.setupId` novo, lido com `textOrNull`; documentos antigos viram `null`.
- `GithubClient` ganhou métodos de escrita e leitura pelo JWT do App. Os mocks completos do tipo nos testes da API
  foram atualizados no develop.
- `handlePullRequestWebhook`: PR de repositório sem board agora faz uma leitura em `repoSetup`.
- `POST /boards` apaga o `repoSetup` do repositório antes de criar o board.

## Verificar no `/test`

Afirmações do handoff que a leitura não confirma, mais as que as correções criaram. A primeira sustenta o corte:

1. Fluxo inteiro no emulador com o preset de fixture, adaptação desligada: `POST /boards/setup` 202, andamento até
   `ready`, "Fazer merge", "Continuar para criar o board", prévia com colunas e regras, "Criar board". Repro:
   `/pt-br/boards/new?repository=<o>/<r>` com `BOARD_PRESET_REF` definida.
2. Recarregar a página com o preparo em `writing`, `adapting` e `ready`: o wizard volta ao andamento, não ao
   formulário, e o `writing` continua de `skillsDone`. Repro: abrir a PR e dar F5 durante as skills.
3. Conta só maintain: prepara e faz o merge; depois vê `BOARD_IMPORT_FORBIDDEN` no lugar da prévia. Registrar o
   texto exato que aparece (o critério 9 do plano espera o aviso com link e vai falhar em parte).
4. `BOARD_PRESET_REF` vazia com repositório que já tem `board.yml`: sem aviso `unavailable`, fluxo de hoje. Com
   repositório sem `board.yml`: aviso e prévia com `missing`.
5. Preparo repetido com um ativo responde `REPO_SETUP_IN_PROGRESS`; branch `chore/agent-board-setup` já existente
   leva a `failure.code = REPO_SETUP_BRANCH_EXISTS`. Conferir também "Voltar ao preparo" depois de `closed`: a branch
   costuma continuar no GitHub e a nova abertura deve falhar com `REPO_SETUP_BRANCH_EXISTS`.
6. Webhook `pull_request` `closed` com e sem merge na PR de preparo leva a `merged` e `closed`.
7. Adaptação com runner local: o run entra em `adapting`, o runner pega o job e o card de runners mostra
   "Ocupado com a adaptação de um repositório". Sem runner, o botão "Seguir sem adaptar" aparece depois de 2 min e
   leva a `checking` e `ready`. Runner que some: depois de 3 min sem heartbeat, o próximo `GET` falha com
   `REPO_SETUP_ADAPTATION_FAILED`.
8. Adaptação real contra um repositório do GitHub: o `/adapt-pipeline` do preset termina sem `get_card` (a
   ferramenta responde `AGENT_TOOL_NOT_AVAILABLE` no run de setup), commita na `chore/agent-board-setup`, e a
   checagem seguinte lê o commit novo e o `headSha` atualizado.
9. Contra o GitHub real: `getTree` com a branch `chore/agent-board-setup` codificada (`chore%2Fagent-board-setup`)
   responde a árvore; listagem sem token das skills de terceiros; o que acontece com `truncated` no repositório do
   `impeccable`; consumo da cota com o polling de 3 s durante uma adaptação longa.
10. UI do passo 2 e do andamento: tema claro e escuro, 390 px e desktop; formulário e prévia empilham abaixo de
    `xl`; a barra fixa não cobre o último campo; "Ver a PR no GitHub" abre em aba nova como link.

## Lacunas de teste

Lista do handoff, com o veredito desta revisão:

- Rotas `boards/setup` (POST, GET `[id]` com `settleAdaptationRun`, `retry`, `merge`, `skip-adaptation`,
  `detection`, `verify`) sem teste: continua aberta. A detecção agora tem um ramo novo (`setupId` com e sem
  preparo, e `merged` devolvendo `null`).
- `setup-writer` (retomada, binário em blob, pausa entre pedidos) e `setup-sources` sem teste: continua aberta.
  Somou-se o cache da árvore e o 403/429 virando `GITHUB_RATE_LIMITED`.
- `setup-webhook` e `repo-setup-open` sem teste: continua aberta.
- `NewBoardClient` sem teste: continua aberta. Somou-se o aviso condicionado a `missing`.
- `RepoSetupStep` abrindo direto no andamento quando `detection.setupId` vem preenchido: lacuna nova, aberta.
- `RepoSetupFileList` renderizado com arquivos existentes: continua aberta.
- `recheckRepoSetup` só com `checkRepoSetup` mockado e `tick` do runner com run `setup` real: continuam abertas.
- `RepoSetupProgress` sem teste: fechada no develop (`repoSetupProgress.test.tsx`), mas o teste não cobre o link
  "Ver a PR no GitHub".

## Decisões em aberto

1. Estado "Admin precisa criar" (aviso com o link do wizard e botão de copiar, sem chamar o preview para quem é
   maintain) e o passo 3 no indicador. Recomendação: tratar como fatia curta depois do `/test`, sem segurar esta
   PR. O fluxo de admin funciona, e o de maintain termina com uma mensagem que diz o que falta. Se o critério 9 do
   plano for obrigatório para fechar a spec, a etapa volta para o develop com esse escopo.
2. Ler as árvores das skills com o token de instalação em vez de sem token. Recomendação: sim, numa mudança
   própria; antes disso, medir no item 9 do `/test` quantas aberturas por hora cabem.
3. `get_card` recusado no run de setup. Recomendação: esperar o item 8 do `/test`. Se o agente travar, a
   ferramenta passa a devolver um contexto mínimo do preparo (repositório, branch, base) em vez de
   `AGENT_TOOL_NOT_AVAILABLE`.

## Gates

- `pnpm --filter @repo/sdk|api|app|runner|@repo/kanban-contract|@repo/internationalization typecheck`: sem erro.
- `pnpm check`: 1659 arquivos, sem achados.
- `pnpm --filter api test apiErrorCodes`: 2 testes passando.
- A suíte Vitest não foi rodada aqui (é do `/test`). Os números do handoff (api 196 arquivos/2651 testes, app
  225/2005, runner 437, kanban-contract 900, sdk 16) são anteriores às correções.

## Plano de commits

1. `fix(sdk): expose the open repository setup in the detection`: `packages/sdk/src/types/board/repoSetup.ts`
2. `fix(api): return the open setup with the repository detection`:
   `apps/api/app/(routes)/boards/setup/detection/route.ts`
3. `fix(api): list skill trees once and report the GitHub rate limit`:
   `apps/api/(shared)/lib/repo-setup/setup-sources.ts`
4. `fix(app): resume the repository setup progress after a reload`:
   `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/RepoSetupStep.tsx`,
   `apps/app/__tests__/fixtures/repoSetupDetection.ts`
5. `fix(app): show the preset warning only without a board.yml`:
   `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(pages)/new/NewBoardClient.tsx`
6. `fix(app): open the setup pull request through a link`:
   `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/RepoSetupProgress.tsx`
7. `docs(features): board-repo-setup`: `docs/features/board-repo-setup/review/review.md`,
   `docs/features/board-repo-setup/STATE.md`

## Commits realizados

Feitos pela própria etapa, disparada pelo board, e enviados ao remoto (`origin/feat/board-repo-setup`) junto com
o commit deste arquivo:

- `1db7228` fix(sdk): expose the open repository setup in the detection
- `cfeb7ed` fix(api): return the open setup with the repository detection
- `0a679ef` fix(api): list skill trees once and report the GitHub rate limit
- `1e4b99e` fix(app): resume the repository setup progress after a reload
- `48ca331` fix(app): show the preset warning only without a board.yml
- `3b5788f` fix(app): open the setup pull request through a link
- `docs(features): board-repo-setup`, com este arquivo e o `STATE.md`
