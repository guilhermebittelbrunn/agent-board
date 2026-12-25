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

---

# Segunda revisão (2026-12-18): retrabalho depois do `/test`

Escopo: `git diff d555ec08..HEAD`, os quatro commits do retrabalho (`e156465e`, `32e4a2ae`, `cfc93d55`, `1e95ce49`).
Olhei o diff total `origin/main...HEAD` só para confirmar que o retrabalho não mexeu na API nem no SDK: os dois
commits de código tocam apenas `apps/app` e `packages/internationalization`.

## Branch

`feat/board-repo-setup`, reutilizada. O board definiu o nome e, em modo board, a revisão não renomeia nem cria
outra. Base `origin/main` já mesclada. Regex de `.claude/rules/git-commits.md`: `branch OK`.

## Veredito

Aprovado com ressalvas. Os dois defeitos que bloquearam o `/test` estão resolvidos no código:

1. "Seguir sem adaptar" sem timer. `useWaitsForRunner` (`RepoSetupProgress.tsx:33`) calcula o prazo
   (`queuedAt + 120 s`), agenda um `setTimeout` com o tempo que falta e guarda `now` em estado. Quando o prazo
   passa, o `setNow` força o render e o aviso e o botão aparecem. O efeito depende só de `deadline`: se o status sai
   de `adapting`, se `claimed` vira `true` ou se o componente desmonta, o cleanup chama `clearTimeout`
   (`RepoSetupProgress.tsx:50`). Prazo já vencido na montagem cai no `remaining <= 0` sem timer. Um `queuedAt`
   inválido (`NaN`) agenda um único timer de 0 ms e não entra em laço, porque `Object.is(NaN, NaN)` segura o
   efeito. O hook roda antes de qualquer retorno condicional do componente. O teste novo monta com 1 min de fila,
   avança 3 min com timers falsos e encontra o botão.
2. Maintain em `BOARD_IMPORT_FORBIDDEN`. O `NewBoardClient` lê `useVerifyRepository` do repositório escolhido e,
   com `canCreateBoard === false`, não chama `GET /boards/preview`, mostra `AdminRequiredNotice` (alerta, link do
   wizard e botão de copiar) e marca o passo 3 ("Criar board"). A API continua barrando quem não é admin:
   `POST /boards` e `GET /boards/preview` passam por `resolveImportTarget`, que recusa com `BOARD_IMPORT_FORBIDDEN`
   (`apps/api/(shared)/lib/board-import.ts:164`), e o retrabalho não tocou nesse arquivo. O aviso é só UI.

A revisão corrigiu três pontos do aviso de maintain (abaixo). O que fica em aberto é o passo 3 para quem é admin,
que o indicador agora promete e a tela não alcança.

## Achados

| Severidade | Onde | Problema | Ação |
|------------|------|----------|------|
| 🟡 | `NewBoardClient.tsx:147` | A condição era `!needsSetup && canCreateBoard === false`. Com a detecção em erro (sem `BOARD_PRESET_REF`, preset fora do ar), `needsSetup` fica falso e o maintain via "O repositório está pronto" mesmo sem `board.yml`. O handoff diz "com detecção `ready`" e o plano (§5.2) também; o código não fazia isso. | Corrigido: exige `detection.data?.status === "ready"`. Com a detecção em erro, o maintain volta à prévia, que responde `BOARD_IMPORT_FORBIDDEN` com texto verdadeiro. |
| 🟡 | `NewBoardClient.tsx:259` | Maintain num repositório que já tem board (`access.board` é `"taken"` ou `{ boardId }`) recebia "Um admin precisa criar o board" e um link para repassar. O board já existe. | Corrigido: nesse caso mostra `LoadErrorState` com `wizard.readConfig.alreadyHasBoard`. |
| 🟡 | `boards.ts:109` (`wizard.adminRequired.alertDescription`) | "preparou o pipeline" é falso quando o maintain chega a um repositório que já tinha `board.yml`, que foi exatamente o caso medido no `/test` (`sample-app`). | Corrigido: "Você é maintain neste repositório, e só um admin cria o board. Envie este link para um admin do repositório." |
| 🟡 | `NewBoardClient.tsx:44-45`, `186` | `TOTAL_STEPS` passou a 3, mas só o maintain chega ao passo 3. O admin cria o board na tela do passo 2 ("Ler o board.yml") e o indicador mostra "Passo 2 de 3" no momento de criar. O plano (§5.2) previa "Continuar" para um passo 3 com `step=create`, que não foi feito. | Não alterei: muda a navegação do wizard. Fica em Decisões em aberto. |
| 🟢 | `NewBoardClient.tsx:269` | `window.location.origin` lido no render. Hoje é seguro porque o ramo só renderiza com `access.data`, que só existe no cliente (a página não faz prefetch). Se um dia a verificação vier do servidor, quebra o SSR. | Registrado. |
| 🟢 | `AdminRequiredNotice.tsx:23` | O `Alert` do design system tem `role="alert"`, então o aviso é anunciado de forma assertiva ao abrir a tela. É o conteúdo principal da tela, então aceito. | Registrado. |
| 🟢 | `AdminRequiredNotice.tsx:1` | `"use client"` sem estado nem evento; só importado de componente cliente. Inofensivo. | Registrado. |
| ✅ | `RepoSetupProgress.tsx:153-172` | O aviso de runner ausente aparece dentro da `section aria-live="polite"`, então o leitor de tela anuncia quando o timer dispara. | OK |
| ✅ | i18n | Todo texto novo vem de `wizard.adminRequired` e `wizard.steps.create`; o `aria-label` do botão de copiar também. Nenhum `error.code` novo. | OK |

Segurança: o delta não toca guard, sessão, token, webhook nem contrato dos agentes. A única superfície é o aviso de
papel, e a API continua sendo a barreira (ver Veredito).

UI (`web-design-guidelines`, por leitura): o link aparece em `<code>` focável com `translate="no"`, o botão de
copiar tem `aria-label` e o resultado vai para um `<output aria-live="polite">` (`RunnerCommandLine.tsx`). Sem
achado além dos 🟢 acima. `review-animations`: o delta não tem motion.

## Correções aplicadas (no working tree, sem commit)

- `apps/app/.../boards/(pages)/new/NewBoardClient.tsx`: `adminRequired` passa a exigir detecção `ready`
  (`repositoryAccess` extraído de `access.data?.access`); com board já existente, o ramo do maintain mostra
  `alreadyHasBoard` em vez do aviso.
- `packages/internationalization/.../common/boards.ts`: `wizard.adminRequired.alertDescription` sem a afirmação
  "preparou o pipeline".

## Verificar no `/test`

1. Timer sem recarregar. Conta admin, adaptação ligada, nenhum runner de pé: abrir a PR de preparo e deixar a tela
   em "Adaptando o pipeline ao repositório" sem tocar em nada. Em até 2 min a partir do `queuedAt`, o aviso "Nenhum
   runner seu pegou a adaptação" e "Seguir sem adaptar" aparecem sozinhos. Repetir trocando de aba no meio da espera
   (timer em aba de fundo é atrasado pelo navegador; o aviso deve aparecer ao voltar ou logo depois).
2. Maintain com `board.yml` (`sample-app` com `qa-maintainer`): título "Criar o board", passo 3 ativo no indicador
   (e "Passo 3 de 3" em 390 px), alerta com o texto novo, link `<origem>/pt-br/boards/new?repository=<owner>%2F<repo>`
   e "Copiar link" funcionando. Na aba de rede, nenhum `GET /boards/preview`. Claro, escuro e 390 px.
3. Maintain sem `board.yml`: prepara a PR, faz o merge e, depois de "Continuar", cai no aviso (detecção volta
   `ready`). No fake do GitHub o merge não copia a árvore, então isso continua 🔒 no fake; dá para simular abrindo o
   wizard de um repositório que já tem `board.yml`.
4. Maintain com a detecção em erro (API sem `BOARD_PRESET_REF`): deve ver a mensagem de `BOARD_IMPORT_FORBIDDEN`, não
   o aviso de admin.
5. Admin colando o link recebido do maintain: abre o wizard no passo 2 com a prévia e "Criar board".
6. Admin num repositório com `board.yml`: o indicador mostra "Passo 2 de 3" na tela de criar. Registrar como fica e
   se confunde (ver Decisões em aberto).

## Lacunas de teste

| Lacuna | Veredito |
|--------|----------|
| `RepoSetupProgress` sem timer | Fechada pelo teste novo em `repoSetupProgress.test.tsx` (aparece depois do prazo). Falta o caso inverso: o timer é limpo quando `claimed` vira `true` antes do prazo, e o botão não aparece. |
| Estado "Admin precisa criar" e passo 3 | Continua aberta: nenhum teste de componente cobre `NewBoardClient` nem `AdminRequiredNotice`. Casos: maintain + `ready` mostra o aviso e não chama a prévia; maintain + detecção em erro chama a prévia; maintain + board existente mostra `alreadyHasBoard`; admin segue na prévia. |
| `NewBoardClient` (detecção × prévia, aviso `unavailable`) | Continua aberta. |
| `setup-writer`, `setup-sources`, `RepoSetupFileList`, `recheckRepoSetup`, `tick` do runner | Continuam abertas, fora do delta. |
| Varredura por relógio para run `setup` sem leitor | Continua aberta, fora de escopo desta rodada. |

## Decisões em aberto

- Passo 3 para quem é admin. Hoje o admin cria o board na tela do passo 2 e o indicador diz "Passo 2 de 3".
  Recomendação: marcar o passo 3 como ativo sempre que a detecção for `ready` e a tela for a de criar (prévia com
  "Criar board"), deixando o passo 2 como "Preparar repositório" ou "Ler o board.yml" concluído. A alternativa do
  plano (botão "Continuar" e `step=create` na URL) dá mais trabalho e acrescenta um clique sem informação nova.
  Não bloqueia: o fluxo do admin cria o board.

## Gates

- `pnpm --filter app typecheck`: sem erro.
- `pnpm --filter @repo/internationalization typecheck`: sem erro.
- `pnpm check`: 1663 arquivos, sem achados.
- `pnpm --filter api test apiErrorCodes`: não rodei. Nenhum `error.code` mudou no delta nem nas correções; o `/test`
  anterior mediu 1 arquivo, 2 testes, passando.
- Suíte do app: não rodei (é do `/test`). O handoff do retrabalho mediu 226 arquivos e 2008 testes.

## Plano de commits (segunda revisão)

1. `fix(app): show the admin notice only when the board.yml is on the base`:
   `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(pages)/new/NewBoardClient.tsx`
2. `fix(internationalization): drop the prepared claim from the admin notice`:
   `packages/internationalization/translations/apps/app/pages/common/boards.ts`
3. `docs(features): board-repo-setup review`: `docs/features/board-repo-setup/review/review.md`,
   `docs/features/board-repo-setup/STATE.md`

## Commits realizados (segunda revisão)

A etapa rodou pelo board e aplicou o plano sem mudanças. Os commits foram enviados ao remoto
(`origin/feat/board-repo-setup`) junto com o commit deste arquivo:

- `1e6b9f7` fix(app): show the admin notice only when the board.yml is on the base
- `02b16d5` fix(internationalization): drop the prepared claim from the admin notice
- `docs(features): board-repo-setup review`, com este arquivo e o `STATE.md`

O passo 3 para quem é admin ficou como está. A mudança é pequena e não bloqueia, mas mexe no que a pessoa vê, e o
`/test` vai registrar se o "Passo 2 de 3" na tela de criar confunde (item 6 da lista acima).

---

# Terceira revisão (2026-12-18): timer do "Seguir sem adaptar"

Escopo: `git diff 81aaf4ce..HEAD`. Código só em `apps/app`: `61e0c4e7` (correção do timer em `RepoSetupProgress.tsx`)
e `c0ab3a32` (testes do `/test`: `newBoardClientAdminRequired.test.tsx` e dois casos novos em
`repoSetupProgress.test.tsx`). O resto do delta é documentação do fluxo. Nada mudou na API, no SDK nem no i18n.

## Branch

`feat/board-repo-setup`, reutilizada. O board deu o nome e, em modo board, a revisão não renomeia nem cria outra.
Base `origin/main` já mesclada. Regex de `.claude/rules/git-commits.md`: `branch OK: feat/board-repo-setup`.

## Veredito

Aprovado. O defeito que bloqueou o `/test` está resolvido no código, e a revisão fez dois ajustes pequenos no mesmo
efeito.

`useWaitsForRunner` (`RepoSetupProgress.tsx:40-56`) agora agenda uma função `schedule` que relê `Date.now()` quando o
timer dispara. Se o relógio de parede ainda não chegou ao prazo, ela agenda outro `setTimeout` com o que falta; só
quando chega, grava `now` e o hook devolve `true`. Li o efeito procurando os riscos que o `/test` pediu:

- Laço apertado: não há. `deadline` e `Date.now()` são inteiros, então o `remaining` positivo vale pelo menos 1 ms, e
  cada volta é um `setTimeout` novo, não recursão síncrona. Na prática, o disparo adiantado de 2 ms medido no `/test`
  gera uma volta a mais.
- Reagendamento infinito: só com prazo inválido. Com `queuedAt` que não parseia, `deadline` vira `NaN`, `NaN <= 0` é
  falso e o código da `61e0c4e7` reagendava um timer de 0 ms (o navegador sobe para 4 ms) para sempre, sem render mas
  com CPU. A segunda revisão tinha registrado que esse caso não entrava em laço; a correção do timer mudou isso.
  Corrigido aqui (ver Achados). O `queuedAt` vem do `repo-setup.mapper.ts:181`, que repassa o ISO normalizado do run,
  então o caso é improvável.
- Cleanup: o cleanup fecha sobre a variável `timer`, que cada volta reescreve, então `clearTimeout` cancela sempre o
  timer pendente. Ele roda no unmount e quando `deadline` muda, o que inclui `claimed` virar `true`, o status sair de
  `adapting` e um `queuedAt` novo depois de "Tentar de novo".
- O teste vermelho do `/test`: com timers falsos, o caso monta com 1 min de fila, recua o relógio de parede 2 ms
  (`vi.setSystemTime`), avança 60 s e depois 10 ms. No primeiro avanço o `schedule` vê `remaining = 2` e reagenda;
  no segundo, `remaining <= 0` e o `setNow` dispara o render com o aviso. O código anterior gravava `now` 2 ms antes
  do prazo e parava, que é o vermelho do relatório. O Vitest 4 falsifica `Date` por padrão, então `setSystemTime` mexe
  só no relógio de parede, como no navegador. Não rodei a suíte; a conta é por leitura.

O handoff declara o que ficou de fora: a varredura por relógio para run `setup` sem leitor e os ajustes visuais médios
e baixos. Não menciona o "Passo 2 de 3" do admin, que o `/test` confirmou como confuso (item 6 do relatório). Ver
Decisões em aberto.

## Achados

| Severidade | Onde | Problema | Ação |
|------------|------|----------|------|
| 🟡 | `RepoSetupProgress.tsx:47` | Com `deadline` `NaN`, `remaining <= 0` é falso e o `schedule` reagendava um timer de 0 ms sem fim. Antes da `61e0c4e7` o mesmo caso disparava um único timer. | Corrigido: a condição passou a `!(remaining > 0)`. `NaN` cai no ramo do `setNow`, que não agenda nada, e o hook devolve `false` como antes (`now >= NaN` é falso). |
| 🟢 | `RepoSetupProgress.tsx:51` | Comentário em português; todos os comentários de `apps/app` estão em inglês. O comentário em si é legítimo (explica a diferença entre relógio monotônico e de parede, que não se vê no código). | Corrigido: traduzido para inglês, mesmo conteúdo. |
| 🟢 | `repoSetupProgress.test.tsx`, "does not offer to skip when a runner claims the run before the deadline" | O teste passa mesmo sem o `clearTimeout`: com `claimed: true`, `deadline` vira `null` e o hook devolve `false` qualquer que seja o `now`. Ele prova o comportamento visível, não a limpeza do timer. | Registrado em Lacunas. |
| 🟢 | `develop/handoff.md` | A seção do segundo retrabalho não diz o que aconteceu com o "Passo 2 de 3" do admin, que o `/test` mediu. | Registrado em Decisões em aberto. |
| ✅ | `newBoardClientAdminRequired.test.tsx` | Cobre os quatro casos que a segunda revisão pediu (maintain + `ready`, detecção em erro, board existente, admin) e mais o `needs_setup`. Usa as chaves do dicionário, sem texto solto. | OK |

Segurança: o delta não toca guard, sessão, token, webhook, contrato dos agentes nem conteúdo de card. Sem superfície de
segurança.

UI: o delta não muda marcação nem estilo, só quando o aviso aparece. O aviso continua dentro da `section
aria-live="polite"` que a segunda revisão conferiu. `web-design-guidelines` e `review-animations`: nada a revisar,
o delta não tem motion.

## Correções aplicadas (no working tree, sem commit)

- `apps/app/.../boards/(components)/RepoSetupProgress.tsx`: `if (remaining <= 0)` virou `if (!(remaining > 0))`,
  para que prazo inválido não reagende sem fim; o comentário do `setTimeout` passou para inglês.

## Verificar no `/test`

1. Timer sem recarregar, no navegador. Conta admin, adaptação ligada, nenhum runner de pé: abrir a PR de preparo e
   deixar a tela em "Adaptando o pipeline ao repositório". Ao passar 120 s do `queuedAt`, o aviso "Nenhum runner seu
   pegou a adaptação" e "Seguir sem adaptar" aparecem sozinhos, sem F5, em no máximo alguns milissegundos depois do
   prazo. É a afirmação que segura o desbloqueio da feature. Para conferir a causa, repetir o que o `/test` fez na
   rodada anterior (comparar o instante do disparo com o prazo) e confirmar que, quando o timer adianta, há uma
   segunda volta e o aviso aparece.
2. Aba em segundo plano durante a espera: o navegador atrasa timers de aba oculta; o aviso deve aparecer ao voltar
   para a aba ou logo depois.
3. Runner pega o run antes dos 120 s: o aviso não aparece, nem depois que os 120 s passam, e a tela segue para
   "Conferindo referências".
4. Suíte: `repoSetupProgress.test.tsx` deve ter 6 testes passando, incluindo o de deriva que estava vermelho.

## Lacunas de teste

| Lacuna | Veredito |
|--------|----------|
| `RepoSetupProgress` timer: relógio de parede × timer | Fechada pelo teste de deriva do `/test`, que a correção torna verde pela leitura acima. |
| Timer limpo quando `claimed` vira `true` | Aberta em parte: o teste novo prova que o botão não aparece, mas passaria sem o `clearTimeout`. Para provar a limpeza, espiar `clearTimeout` (ou contar timers pendentes com `vi.getTimerCount()`) depois do `rerender`. |
| `queuedAt` inválido não reagenda sem fim | Aberta: montar com `queuedAt: "x"`, avançar alguns segundos e conferir `vi.getTimerCount() === 0` e nenhum aviso. |
| Estado "Admin precisa criar" e passo 3 para maintain | Fechada pelo `newBoardClientAdminRequired.test.tsx` (o `/test` também mediu no e2e). |
| Passo 3 para quem é admin | Continua aberta, é decisão de UX (abaixo). |
| `setup-writer`, `setup-sources`, `RepoSetupFileList`, `recheckRepoSetup`, `tick` do runner | Continuam abertas, fora do delta. |
| Varredura por relógio para run `setup` sem leitor | Continua aberta, fora de escopo. |

## Decisões em aberto

- Passo 3 para quem é admin. O `/test` confirmou que o indicador mostra "Passo 2 de 3", com "Criar board" pendente, na
  tela que tem o botão "Criar board", e classificou como médio, sem bloquear. A recomendação continua a da segunda
  revisão: marcar o passo 3 como ativo quando a detecção é `ready` e a tela é a de criar. A revisão não aplicou porque
  muda o que a pessoa vê no wizard; o handoff também não registra a escolha. Pode ir numa rodada própria ou na spec
  dos polimentos visuais.

## Gates

- `pnpm --filter app typecheck`: sem erro.
- `pnpm check`: 1664 arquivos, sem achados.
- `pnpm --filter api test apiErrorCodes`: não rodei. Nenhum `error.code` nem chave de i18n mudou no delta ou nas
  correções; o `/test` mediu 1 arquivo, 2 testes, passando.
- Suíte do app: não rodei (é do `/test`). O handoff mediu `repoSetupProgress.test.tsx` com 6 testes passando, antes
  das correções desta revisão.

## Plano de commits (terceira revisão)

1. `fix(app): stop rescheduling the no-runner timer on an invalid deadline`:
   `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/RepoSetupProgress.tsx`
2. `docs(features): board-repo-setup review`: `docs/features/board-repo-setup/review/review.md`,
   `docs/features/board-repo-setup/STATE.md`

## Commits realizados (terceira revisão)


- `f9cc4ae0` fix(app): stop rescheduling the no-runner timer on an invalid deadline
- `docs(features): board-repo-setup review`, com este arquivo e o `STATE.md`.

Os dois commits foram enviados para `origin/feat/board-repo-setup` no fim da etapa, pelo próprio disparo do board.
