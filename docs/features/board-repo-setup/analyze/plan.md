# Plano: Preparar o repositório pelo board na criação do board

> Spec de origem: [`specs/features/board-repo-setup.md`](../../../../specs/features/board-repo-setup.md)
> (`approved`, valor alto, esforço G). Branch: `feat/board-repo-setup`. Protótipo:
> [`docs/design/prototypes/board-repo-setup.html`](../../../design/prototypes/board-repo-setup.html).

Este plano cobre a spec inteira num card único (resposta à Pergunta 1, seção 13). As quatro fatias da seção 0
são a ordem de implementação e de commits dentro da branch `feat/board-repo-setup`.

## 0. Tamanho e sequenciamento

A spec cruza `@repo/kanban-contract`, `@repo/sdk`, a API (GitHub, Firestore, webhook, orquestrador), o runner,
o app e a infra do GitHub App. O card é único, então o `/develop` entrega perto de 60 arquivos numa branch só.
Para o diff continuar revisável, o `/develop` segue as fatias abaixo na ordem, fecha os gates (`typecheck`,
`lint`, testes do workspace) ao fim de cada uma, faz os commits daquela fatia antes de começar a próxima e
manda um `post_update` por fatia concluída. Cada fatia degrada para o comportamento anterior quando a seguinte
ainda não existe, o que permite parar com o trabalho consistente se a etapa chegar perto do limite de 200
turnos (`limits.maxTurnsPerStage`). Nesse caso o `/develop` encerra com `failed`, diz qual fatia ficou de fora
e o redisparo continua dali.

| # | Fatia | Entrega observável | Depende de |
|---|-------|--------------------|------------|
| 1 | `link-and-install` | Passo 1 com as abas "Com o App" e "Colar link"; verificação pelo JWT do App; botão "Instalar o App" e volta pela Setup URL. O passo 2 continua o de hoje. | nada |
| 2 | `setup-preview` | Leitura do preset (manifesto + lock + modelo do `board.yml`), detecção do que o repositório tem, formulário e preview em abas. O botão "Abrir PR de preparo" fica oculto. | nada (paralela à 1) |
| 3 | `setup-pull-request` | Documento `repoSetup`, PR de preparo em rascunho pela Git Database API com o pipeline e as 25 skills, checagem de referências em TypeScript, andamento, "Fazer merge", webhook e polling, passo 3. Sem adaptação: a PR fica pronta logo depois da checagem. | 1 e 2 |
| 4 | `setup-adaptation` | Run de tipo `setup` no runner local rodando `/adapt-pipeline --board` na branch da PR, nova checagem depois do commit do agente, "Seguir sem adaptar". | 3 |

Ordem no card: 1, 2, 3, 4. As fatias 1 e 2 não dependem uma da outra, mas entram em sequência porque mexem no
mesmo `NewBoardClient.tsx` e no mesmo bloco `wizard` do dicionário. Os commits seguem `git-commits.md` dentro de
cada fatia (contrato → SDK → API → runner → app → i18n, um commit por pacote ou app), e a seção 10.9 lista o
conteúdo de cada fatia.

## 1. Contexto

### 1.1 Problema e valor

Hoje o passo 1 do wizard só lista repositórios das instalações do App (`listAdminRepositories`,
`apps/api/(shared)/lib/board-import.ts:199`), e o passo 2 para em "arquivo não encontrado" quando falta
`.kanban/board.yml` (`resolveImportTarget`, `board-import.ts:140`; `NewBoardClient.tsx:129-144`). Quem parte de um
repositório comum precisa instalar o App por fora e rodar `node kit/apply.mjs`, que também não leva as skills.
Com esta entrega, a pessoa cola o link, instala o App sem sair do fluxo, recebe uma PR com o pipeline inteiro e
cria o board depois do merge, sem terminal.

### 1.2 Fontes lidas

- Spec completa e protótipo (618 linhas): passos, abas, estados, textos e notas técnicas.
- Preset no `guilhermebittelbrunn/ai-tooling`, tag `generic/v1.0.0`, lido com `gh api`: `generic/manifest.yml`,
  `generic/skills-lock.json`, `generic/scripts/fetch-skills.py`, `generic/.claude/scripts/check-skill-refs.py`,
  `generic/install.sh`, `generic/.claude/commands/adapt-pipeline.md`, `generic/.kanban/setup.sh`,
  `generic/.kanban/board.yml`, `generic/.claude/settings.json`, `generic/CLAUDE.pipeline.md` e a árvore de `generic/`
  (50 arquivos, cerca de 480 KB).
- Medição das skills de terceiros nas árvores de origem, no commit fixado no lock (`gh api .../git/trees/<commit>`):
  695 arquivos, 15,4 MB, 68 arquivos que não são texto (52 só na `hallmark`), maior arquivo com 1,1 MB
  (`impeccable`). Tamanho dos repositórios de origem: `pbakaus/impeccable` 999.636 KB, `Nutlope/hallmark`
  233.523 KB, `Leonxlnx/taste-skill` 192.494 KB.
- Docs do GitHub, lidos pela API de artigos do docs.github.com: Setup URL (o `installation_id` pode ser forjado e
  não deve ser confiado), compartilhamento do App (parâmetro `state` na URL de instalação), limites secundários
  (80 requisições que geram conteúdo por minuto e 500 por hora), `GET /repos/{owner}/{repo}/installation` (exige
  JWT do App) e `POST /git/trees` (campo `content` grava o blob no próprio pedido; `base_tree` encadeia árvores).

### 1.3 Referências não lidas ou só em parte

- Os parâmetros `suggested_target_id` e `repository_ids[]` da URL de instalação com repositório marcado não
  aparecem nas páginas do GitHub que consegui ler. Uso conhecido, mas sem documentação conferida: o plano usa
  os dois só quando consegue os ids e cai na URL simples quando não consegue (seção 4.2).
- O `WebFetch` não estava liberado nesta sessão. Os docs vieram por `curl` na API de artigos.

### 1.4 Objetivos

1. Escolher repositório pelo link, com mensagens distintas para link inválido, repositório inexistente ou sem
   acesso, App não instalado e papel abaixo de maintain.
2. Instalar o App a partir do wizard e voltar a ele pela Setup URL com o repositório escolhido.
3. Detectar o que o repositório tem e, quando falta o `board.yml`, oferecer o formulário com preview ao vivo.
4. Abrir a PR de preparo em rascunho, num commit, na branch `chore/agent-board-setup`, com o pipeline e as 25
   skills, respeitando o que o repositório já tem.
5. Adaptar à stack pelo runner (opcional, ligado por padrão quando a stack difere) e conferir as referências
   antes de a PR sair de rascunho.
6. Acompanhar a PR, fazer o merge pelo board e criar o board no passo 3.

### 1.5 Fora de escopo (da spec, mantido)

Aba "Seus repositórios"; criar o board a partir da branch da PR; atualizar o preset em repositório que já tem
board; aposentar o `kit/`. Além disso, por decisão deste plano: badges de prontidão em cada linha da aba
"Com o App" (exigiriam ler cada repositório da lista) e execução da adaptação na nuvem (só runner local, como a
auditoria do backlog, `backlog-audit-start.ts:15`).

### 1.6 Corte de MVP

O corte é o da spec. A fatia 3 já entrega o "Sinal de pronto" principal com a adaptação desligada (skills de
stack iguais às do agent-board). A fatia 4 fecha a adaptação.

## 2. Apps impactados, guard e papel

| Área | Impacto |
|------|---------|
| `packages/kanban-contract` | Schemas do manifesto, do lock e das opções do formulário; plano de arquivos; mesclagem de seção; geração do `board.yml`; estados do `repoSetup`; `RUN_KINDS` ganha `setup` |
| `packages/sdk` | Action nova `repoSetup` e tipos em `types/board/repoSetup.ts` |
| `apps/api` | Rotas em `/boards/setup/*`, métodos novos no `GithubClient` (e no fake), leitor do preset, escrita em lote, checagem de referências, repositório `repoSetup`, webhook, run `setup` no claim, no guard dos agentes e no orquestrador, env nova |
| `apps/runner` | `RUN_KINDS` local ganha `setup`; prompt e ferramentas permitidas para o tipo novo |
| `apps/app` | Wizard de três passos, componentes e hooks novos |
| `packages/internationalization` | Bloco `wizard` ampliado e códigos novos em `apiErrors` |

Não existe board durante o preparo, então todas as rotas novas usam `requireSessionApi`
(`apps/api/app/(guards)/session.ts:37`) e conferem o papel da pessoa no repositório a cada chamada (seção 6).

## 3. Dados (Firestore)

### 3.1 Coleção `repoSetup`

Um documento por repositório, com id `boardIdForRepository(fullName)` (`board-import.ts:67`, `owner--name` em
minúsculas). O id fixo garante um preparo por repositório e deixa o webhook achar o documento sem consulta.

| Campo | Tipo | Default | Por quê |
|-------|------|---------|---------|
| `repository` | `{ installationId, owner, name, fullName, defaultBranch, private }` | sem default | Mesmo formato de `BoardRepositoryDTO` (`packages/sdk/src/types/board/board.ts:17`); vem do servidor, nunca do cliente |
| `userId` | string | sem default | Quem abriu o preparo; usado como `triggeredBy` do run de adaptação |
| `presetRef` | string | env | Tag usada, gravada também no topo do `board.yml` |
| `options` | `RepoSetupOptions` | sem default | O formulário validado; o servidor regenera o `board.yml` e o plano a partir dele |
| `choices` | `Record<path, "keep" \| "preset">` | `{}` | Escolha por arquivo que já existia |
| `status` | `RepoSetupStatus` | `"writing"` | Seção 3.2 |
| `progress` | `{ step, skillsDone: string[], skillsTotal, treeSha, commitSha }` | sem default | Ponto de retomada da escrita em lote |
| `branch` | string | `"chore/agent-board-setup"` | Decisão da spec |
| `baseSha` | string \| null | null | Commit da base em que o preparo começou |
| `headSha` | string \| null | null | Último commit conhecido da branch da PR |
| `pullRequest` | `{ number, url, draft }` \| null | null | |
| `runId` | string \| null | null | Run de adaptação |
| `checkProblems` | string[] (até 20) | `[]` | Saída da checagem de referências |
| `failure` | `{ code, detail }` \| null | null | `detail` traz o nome da skill ou o arquivo que falhou |
| `leaseUntil` | Timestamp \| null | null | Trava da escrita em lote (seção 4.5) |
| `prCheckedAt` | Timestamp \| null | null | Limita a consulta ao GitHub no polling |
| `createdAt` / `updatedAt` | Timestamp | now | O mapper normaliza para ISO |

Sem soft delete. O documento é apagado quando o board é criado (`POST /boards`, `apps/api/app/(routes)/boards/route.ts:30`).
Documento antigo de um preparo abandonado não atrapalha: um novo `POST /boards/setup` sobrescreve o que estiver
em `failed` ou `closed`.

### 3.2 Estados

Definidos em `packages/kanban-contract/src/repoSetup.ts`:

```ts
export const REPO_SETUP_STATUSES = [
  "writing",       // montando árvores, commit, branch e PR
  "adapting",      // run de adaptação na fila ou rodando
  "checking",      // conferindo as referências de skill na branch
  "ready",         // PR fora de rascunho, esperando merge
  "merged",        // merge na base; o wizard relê o board.yml
  "check_failed",  // checagem reprovou; a PR fica em rascunho
  "failed",        // escrita ou adaptação falhou; failure.code diz o motivo
  "closed",        // PR fechada sem merge
] as const;
```

Transições: `writing → adapting | checking`; `adapting → checking | failed`; `checking → ready | check_failed`;
`ready → merged | closed`; `failed` (na escrita) volta a `writing` pelo "Tentar de novo"; `adapting` vai a
`checking` pelo "Seguir sem adaptar".

### 3.3 Consultas

Só por id (`findById`, transação de lease). Nada de lista, então o limite do `BaseRepository` (`findAll` lê a
coleção inteira, `base.repository.ts:81`) não pesa. Sem índice novo. O claim do runner continua com a consulta
de hoje (`runner.repository.ts:392-399`).

### 3.4 Regras

`firestore.rules:32-33` nega tudo por padrão; a coleção é só do servidor. Sem mudança.

## 4. API

### 4.1 Rotas

| Método e caminho | Guard | Fatia | O que faz |
|------------------|-------|-------|-----------|
| `GET /boards/setup/verify?repository=o/r` | sessão + papel | 1 | Instalação pelo JWT, papel da pessoa, link de instalação |
| `GET /boards/setup/detection?repository=o/r` | sessão + papel maintain | 2 | Preset + o que o repositório tem |
| `POST /boards/setup` | sessão + papel maintain | 3 | Cria o `repoSetup` e começa a escrita (202) |
| `GET /boards/setup/[id]` | sessão + papel maintain | 3 | Estado; retoma a escrita parada e confere a PR |
| `POST /boards/setup/[id]/retry` | sessão + papel maintain | 3 | Retoma a partir do último ponto salvo |
| `POST /boards/setup/[id]/merge` | sessão + papel maintain | 3 | `mergePullRequest` com o `headSha` |
| `POST /boards/setup/[id]/skip-adaptation` | sessão + papel maintain | 4 | Cancela o run e vai para a checagem |

`/boards/setup` é segmento estático e vence `/boards/[id]` no roteamento do Next, como `/boards/repositories` e
`/boards/preview` já fazem. Os ids de board têm sempre `--`, então não há colisão.

### 4.2 Verificação pelo link (fatia 1)

`apps/api/(shared)/lib/repo-setup/repo-setup-access.ts`:

1. `getGithubClient()`; sem App configurado, `GITHUB_APP_NOT_CONFIGURED` (padrão de `resolveClient`,
   `board-import.ts:105`).
2. `profile.github?.login` obrigatório, senão `BOARD_GITHUB_ACCOUNT_REQUIRED` (o login vem do documento da pessoa,
   gravado por `syncGithubIdentity`, `user-merge.ts:107`).
3. `client.getRepositoryInstallation(owner, name)` → `GET /repos/{o}/{r}/installation` com o JWT do App
   (`createAppJwt`, `github-app-jwt.ts:12`). 404 quer dizer App ausente **ou** repositório inexistente: o GitHub
   não distingue os dois sem token. A resposta é `installation: "missing"` com o link de instalação.
4. Com a instalação, `client.getRepository(ref)` (token de instalação) dá `defaultBranch`, `private` e os ids, e
   `client.getCollaboratorRole(ref, login)` (`github-rest-client.ts:495`) dá o papel. Papel `none` ou repositório
   404 → `GITHUB_REPOSITORY_NOT_ACCESSIBLE` (já existe). Papel abaixo de `maintain` → `REPO_SETUP_ROLE_TOO_LOW`
   (403, novo).
5. O vínculo com board existente usa a mesma regra de `ImportableRepositoryDTO.board`
   (`types/board/board.ts:93-95`).

Link de instalação (`install-url.ts`), montado só no servidor a partir de `GITHUB_APP_SLUG`:

- base `https://github.com/apps/<slug>/installations/new?state=<owner/name>`;
- quando o repositório é público, a API lê `GET /repos/{o}/{r}` com o token de qualquer instalação do App para
  pegar `owner.id` e `id`, e usa `.../installations/new/permissions?suggested_target_id=<ownerId>&repository_ids[]=<repoId>&state=...`
  (marcação prévia; ver 1.3);
- sem `GITHUB_APP_SLUG`, `installUrl: null` e o app mostra o texto de hoje (`firstAccess.installApp`).

A Setup URL do App aponta para `<app>/pt-br/boards/new`. O GitHub volta com `installation_id`, `setup_action` e
`state`. O wizard ignora `installation_id` (pode ser forjado, ver 1.2) e usa só o `state`, validado pela mesma
regex de `repositoryFullNameSchema` (`validation/board.schema.ts:9`), para refazer a verificação.

### 4.3 Leitura do preset e detecção (fatia 2)

`preset-source.ts` lê o ai-tooling público:

- `GET https://raw.githubusercontent.com/guilhermebittelbrunn/ai-tooling/<ref>/generic/<path>` para o manifesto, o
  lock, o modelo `.kanban/board.yml`, o `setup.sh` e cada arquivo do plano;
- `GET /repos/guilhermebittelbrunn/ai-tooling/git/trees/<ref>?recursive=1` uma vez, para listar `generic/skills/*`
  e pegar o `mode` (executável ou não) de cada arquivo;
- cache em memória por `ref` (a tag é imutável na prática), como o cache de permissão
  (`github-permission-cache.ts:3`);
- no modo emulador (`resolveGithubClientMode`, `github-app-config.ts:37`), um preset de fixture pequeno em
  `apps/api/(shared)/lib/repo-setup/fixtures/` (manifesto com três arquivos, uma skill própria e uma do lock), para o
  `/test` e o E2E rodarem sem rede.

Manifesto e lock passam pelos schemas do contrato (`presetManifestSchema`, `skillsLockSchema`). Falha de rede
ou schema inválido → `REPO_SETUP_PRESET_UNAVAILABLE` (502). Env vazia → `REPO_SETUP_PRESET_NOT_CONFIGURED`
(503) e o wizard volta ao passo 2 de hoje.

`repo-detection.ts` lê o repositório na branch padrão:

- `client.getTree(ref, defaultBranch, { recursive: true })`: um pedido dá o conjunto de caminhos. Se o GitHub
  devolver `truncated: true` (mais de 100.000 entradas ou 7 MB), a detecção cai para `readFile` em cada destino
  do manifesto e lista só `.claude/skills` sem recursão;
- para destinos que existem e têm modo `section` ou são comandos, lê o conteúdo (`readFileUpTo`,
  `github-rest-client.ts:469`) e classifica a seção "Modo board" com a mesma regra do kit (`marked`, `unterminated`,
  `unmarked`, `absent`; `kit/apply.mjs:62-79`) e a presença do `title` (`## Pipeline de agentes`);
- skills existentes: diretórios com `.claude/skills/<nome>/SKILL.md`;
- lockfile → comando sugerido: `pnpm-lock.yaml` → `pnpm install --frozen-lockfile`; `package-lock.json` →
  `npm ci`; `yarn.lock` → `yarn install --frozen-lockfile`; `bun.lock`/`bun.lockb` → `bun install`; nenhum →
  `null`;
- `stackMatchesAgentBoard`: `turbo.json` + `pnpm-lock.yaml` + `apps/api` + `apps/app` na raiz. Quando falso, a
  adaptação começa ligada (regra da spec);
- `.kanban/board.yml` presente → `status: "ready"` e o wizard segue o fluxo de hoje (`GET /boards/preview`). Um
  `repoSetup` em andamento → `status: "in_progress"` com o id.

### 4.4 PR de preparo (fatia 3)

`POST /boards/setup` valida `{ repository, options, choices }` com `parseOpenRepoSetup`, confere papel, relê a
detecção e o preset no servidor, gera o `board.yml` com o mesmo código do cliente e o valida com
`parseBoardConfig` (`boardConfig.ts:375`). Config inválida → `REPO_SETUP_CONFIG_INVALID` (422) com as issues.
`board.yml` já existente na base → `REPO_SETUP_ALREADY_CONFIGURED` (409). Preparo ativo (`writing`, `adapting`,
`checking`, `ready`) → `REPO_SETUP_IN_PROGRESS` (409). Depois grava o documento em `writing`, responde 202 com o
DTO e agenda a escrita com `after()` de `next/server` (precedente: `web-push/schedule-push.ts:1`).

`setup-writer.ts`, `advanceRepoSetup(id)`:

| Passo | Pedidos ao GitHub | Ponto salvo |
|-------|-------------------|-------------|
| base | `GET /git/ref/heads/<base>` e `GET /git/commits/<sha>` | `baseSha`, árvore base |
| pipeline | Uma `POST /git/trees` com `base_tree` e os arquivos do plano em `content` (texto): arquivos do manifesto, skills próprias, `.claude/skills-lock.json`, `board.yml` gerado, `setup.sh` gerado | `progress.treeSha` |
| skills | Para cada skill do lock que o repositório não tem: `GET /repos/<origem>/git/trees/<commit>?recursive=1`, filtro por `path` + `include` + `license` (mesma regra de `fetch-skills.py`), conteúdo por `raw.githubusercontent.com/<origem>/<commit>/<arquivo>`; texto vai em `content`, binário vira `POST /git/blobs` em base64; uma `POST /git/trees` encadeada por lote de até 3 MB | `treeSha`, `skillsDone[]` |
| commit | `POST /git/commits` com `parents: [baseSha]` e mensagem `chore: set up agent-board pipeline (generic/v1.0.0)` | `commitSha` |
| branch | `POST /git/refs` `refs/heads/chore/agent-board-setup`; 422 "already exists" → `REPO_SETUP_BRANCH_EXISTS` | |
| PR | `createPullRequest` com `draft: true` (`github-rest-client.ts:521`), título "chore: set up agent-board pipeline" | `pullRequest` |
| saída | adaptação ligada → enfileira o run (fatia 4) e vai a `adapting`; senão, `checking` e roda a checagem | |

Regras da escrita:

- Texto ou binário: byte NUL nos primeiros 8 KB ou `TextDecoder("utf-8", { fatal: true })` falhando → binário.
- `mode` de cada entrada vem da árvore de origem (`100755` para `.sh` e `check-skill-refs.py`).
- Pedidos que geram conteúdo saem um por vez, com pelo menos 750 ms entre eles: o teto secundário do GitHub é 80
  por minuto. Um preparo completo dá cerca de 95 pedidos assim (68 blobs, cerca de 20 árvores, commit, ref, PR,
  `markReadyForReview`), abaixo dos 500 por hora, mas só cabem uns cinco preparos por hora na mesma instalação.
- Downloads do `raw.githubusercontent.com` com concorrência 8; não contam no limite da API.
- Skill sem `SKILL.md` na origem, árvore 404 ou download falho → `failed` com `failure: { code:
  "REPO_SETUP_SKILL_UNAVAILABLE", detail: "<skill>" }`. A PR não abre sem ela (risco da spec).
- 403 de limite secundário → `failed` com `GITHUB_RATE_LIMITED`; o "Tentar de novo" retoma de `skillsDone`.
- Orçamento de 240 s por execução. Acabou o tempo, a escrita grava o ponto e solta o lease; o próximo
  `GET /boards/setup/[id]` com lease vencido retoma em `after()`. As rotas exportam `maxDuration = 300`.

Mesclagem com o que já existe (`packages/kanban-contract/src/repoSetupMerge.ts`, funções puras):

| Modo no manifesto | Destino ausente | Destino existe |
|-------------------|-----------------|----------------|
| `create` | novo | `choices[path]`: `keep` (default, não entra na árvore) ou `preset` (substitui) |
| `adapt` (não comando) | novo, marcado "adaptado" quando a adaptação está ligada | igual a `create` |
| `adapt` (comando em `.claude/commands/`) | novo | só ganha o bloco `<!-- board-mode:start -->…<!-- board-mode:end -->` do arquivo do preset, inserido antes do primeiro `## `, como `insertSection` (`kit/apply.mjs:81-93`). Seção `marked` → mantém; `unmarked` → mantém e marca "divergente", como o kit |
| `section`, `CLAUDE.md` | novo com o trecho | anexa o trecho no fim se o `title` não aparece |
| `section`, `.claude/settings.json` | novo | mescla JSON: união de `permissions.allow` e `additionalDirectories`, e o hook `PreToolUse` entra se nenhum hook tiver o mesmo `command`. JSON inválido no repositório → mantém o arquivo e marca "divergente" |
| skill própria ou do lock | nova | intocada |

`when`: `{ stage: <key> }` exige a etapa ligada; `{ backlog: "specs" }` exige origem `specs`;
`{ specAuthoring: true }` exige o switch ligado (nenhuma entrada da v1.0.0 usa, mas o schema aceita).

### 4.5 Andamento, merge e webhook (fatia 3)

`GET /boards/setup/[id]`:

- `writing` com `leaseUntil` vencido → toma o lease numa transação e agenda `advanceRepoSetup` em `after()`;
- `ready` ou `check_failed` → no máximo a cada 15 s (`prCheckedAt`), `getPullRequest`
  (`github-rest-client.ts:554`): mergeada → `merged`; fechada → `closed`. É o mesmo caminho por polling da
  auditoria do backlog (`refreshAuditPullRequest`, `backlog-audit-pull-request.ts:95`) e cobre o ambiente sem
  webhook;
- devolve o DTO.

`POST /boards/setup/[id]/merge`: exige `ready`, chama `mergePullRequest(repo, number, { sha: headSha, method:
"squash" })` (`github-rest-client.ts:744`) e grava `merged`. Erros do GitHub saem pelos códigos de hoje
(`PULL_REQUEST_NOT_MERGEABLE`, `PULL_REQUEST_HEAD_CHANGED`, `GITHUB_PULL_REQUEST_REJECTED`; `github-errors.ts:30-64`).
Fora de `ready` → `REPO_SETUP_NOT_READY` (409).

Webhook: em `handlePullRequestWebhook` (`pull-request/pull-request-webhook.ts:400`), quando não há board para o
repositório (`:418-426`), procurar `repoSetupRepository.findById(boardIdForRepository(fullName))`; se a instalação
bate, o número da PR bate e o evento é `closed` com `merged`, gravar `merged` (sem merge: `closed`) e devolver
`handled: true` para a deduplicação registrar a entrega (`webhook/route.ts:78-103`).

### 4.6 Checagem de referências (fatia 3)

`apps/api/(shared)/lib/repo-setup/skill-refs.ts` porta o `check-skill-refs.py` para TypeScript: os quatro padrões
`EXPLICIT`, o `BACKTICK` filtrado por `PIPELINE_SKILLS`, os marcadores `stack:begin`/`stack:end` e as skills do
Claude Code. Diferenças deliberadas:

- `PIPELINE_SKILLS` sai do manifesto (`skills.own`) somado às chaves do lock, em vez da lista fixa do script;
- os arquivos lidos são `.claude/agents/**`, `.claude/commands/**`, `.claude/rules/**`, `.claude/cycle-policy.md`,
  `CLAUDE.md` e os três docs que o manifesto grava. O script também varre todo `docs/**/*.md`, mas num
  repositório alheio isso pode passar de centenas de arquivos, e esses docs não são instrução de agent.

A checagem lê a árvore da branch da PR (`getTree` em `headSha`) e o conteúdo desses arquivos pela API. Passou →
`markReadyForReview` (`github-rest-client.ts:710`) e `ready`. Reprovou → `check_failed` com até 20 linhas em
`checkProblems`; a PR fica em rascunho e o wizard mostra as linhas. O `.py` vai para o repositório mesmo assim, e o
`/adapt-pipeline` roda a versão Python no fim (passo 5 do comando).

### 4.7 Adaptação pelo runner (fatia 4)

Precedente: a auditoria do backlog é um run sem card (`startBacklogAudit`, `backlog-audit-start.ts:15`;
`enqueueBacklogAudit`, `run.repository.ts:668`). O run de preparo vai além: não tem board.

- Contrato: `RUN_KINDS` (`packages/kanban-contract/src/run.ts:40`) ganha `"setup"`; `RUN_TRIGGERS` ganha
  `"repo_setup"`; `REPO_SETUP_ADAPT_STAGE = { key: "adapt", command: "/adapt-pipeline", model: "opus", effort: "high" }`.
- `RunRecord` (`mappers/run.mapper.ts:48`) ganha `setupId`; o run fica com `boardId: ""`, `cardId: ""`,
  `branch: "chore/agent-board-setup"`, `requestedExecutor: "local"`, `triggeredBy.userId: repoSetup.userId`.
- `runRepository.enqueueRepoSetup(setup)` cria o run numa transação junto com `runId` no `repoSetup`.
- `runnerRepository`: as chamadas a `bumpBoardInTransaction` (`runner.repository.ts:503`, `:576`, `:613`) passam a
  pular `boardId` vazio.
- Claim (`apps/api/app/(routes)/runner/claim/route.ts:49`): para `kind === "setup"`, carrega o `repoSetup` em vez do
  board e monta o job com `toRunnerJobForSetup` (repositório do documento, `baseBranch` da base, `install` do
  formulário, `sandbox` e `secretScan` com os defaults do `boardConfigSchema`).
- Runner: `RUN_KINDS` copiado em `apps/runner/src/job.ts:12` ganha `setup`; o prompt em `session.ts:41-45` vira
  `${command} --board ${setupId}`; as ferramentas permitidas (`session.ts:64-80`) são `complete_stage` e
  `post_update`. Runner antigo não anuncia o tipo e não pega o job (`api.ts:110`).
- Guard dos agentes (`agent-contract/agent-guard.ts:63-75`): `kind === "setup"` carrega o `repoSetup`;
  `setup-tools.ts` aceita `complete_stage` com `cardId === setupId` e `stage === "adapt"`, como `audit-tools.ts:20`.
- Orquestrador: `completeRepoSetupRun` (ao lado de `completeBacklogAuditRun`, `orchestrator.ts:410`). `success` →
  relê `headSha` e vai a `checking`; outro resultado → `failed` com `REPO_SETUP_ADAPTATION_FAILED`. `endRun`
  (`:449`) trata runner perdido do mesmo jeito.
- "Seguir sem adaptar": cancela o run se ainda estiver na fila (mesmo caminho do cancelamento de hoje) e vai a
  `checking`. O wizard mostra o botão depois de 2 minutos em `adapting` sem runner, e sempre em `failed` por
  adaptação.

Risco conhecido: a regra `board-mode.md` do preset manda chamar `get_card` no início. Para o run de preparo o
board recusa (`setup-tools` só aceita as duas ferramentas). Se o agente travar nisso no primeiro uso real, a
correção vai para o `/adapt-pipeline` no ai-tooling, numa tag nova, como a spec prevê.

### 4.8 Erros novos

| `error.code` | Status | Quando |
|--------------|--------|--------|
| `REPO_SETUP_ROLE_TOO_LOW` | 403 | Papel abaixo de maintain |
| `REPO_SETUP_PRESET_NOT_CONFIGURED` | 503 | `BOARD_PRESET_REF` vazia |
| `REPO_SETUP_PRESET_UNAVAILABLE` | 502 | ai-tooling fora do ar ou manifesto/lock inválidos |
| `REPO_SETUP_ALREADY_CONFIGURED` | 409 | `.kanban/board.yml` já existe na base |
| `REPO_SETUP_IN_PROGRESS` | 409 | Já há preparo ativo para o repositório |
| `REPO_SETUP_NOT_FOUND` | 404 | Id sem documento |
| `REPO_SETUP_CONFIG_INVALID` | 422 | Opções geram `board.yml` inválido |
| `REPO_SETUP_NOT_READY` | 409 | Merge, retry ou skip fora do estado certo |
| `REPO_SETUP_BRANCH_EXISTS` | 409 (também em `failure.code`) | `chore/agent-board-setup` já existe |
| `REPO_SETUP_SKILL_UNAVAILABLE` | `failure.code` | Skill do lock não baixou |
| `REPO_SETUP_ADAPTATION_FAILED` | `failure.code` | Run de adaptação terminou sem sucesso |

Os códigos de `failure.code` também ganham copy em `apiErrors`, porque o app mostra com `FormattedError`.
`REPO_SETUP_FAILURE_CODES` fica no contrato e o teste `apiErrorCodesTranslated` passa a ler essa lista também.

## 5. Front (`apps/app`)

### 5.1 Telas

Direção visual travada pela `design-overhaul`; o protótipo vale para fluxo e texto. Sem referência visual da
Uizze nesta análise.

- Tela · repositório escolhido · estados: carregando (verificando), vazio (lista sem repositórios), erro (link
  inválido, sem acesso, papel baixo), cheio (lista; resultado da verificação com "Escolher" ou "Instalar o App").
  Reusa `Tabs`, `Input`, `Button`, `Badge`, `RepositoryPicker`.
- Tela · plano de preparo · estados: carregando (lendo o repositório e o preset), vazio (n/a), erro (preset
  indisponível ou não configurado, com volta ao fluxo de hoje), cheio (checklist da detecção, formulário e
  preview). Reusa `Card`, `HookFormInput`, `HookFormRadioGroup`, `HookFormSwitch`, `HookFormSelect`, `Tabs`,
  `Badge`, `BoardColumnsPreview`, o `<pre>` de `ArtifactContent.tsx:135-139` para o YAML, `Footer`.
- Tela · PR de preparo · estados: carregando (escrevendo, com "n de m skills"), vazio (n/a), erro (`failed`,
  `check_failed`, `closed`, com o motivo e a ação), cheio (linha do tempo, "Ver a PR no GitHub", "Fazer merge").
  Reusa `Badge`, `Progress`, `Spinner`, `Alert`, `Button`.
- Tela · criar board · estados: carregando (relendo o `board.yml` da base), erro (`LoadErrorState`), cheio
  (`BoardColumnsPreview` + `BoardRulesSummary` + "Criar board"), sem permissão (a pessoa é maintain:
  `access.canCreateBoard === false`). Nesse último estado a tela não chama `GET /boards/preview`, que recusa quem
  não é admin com `BOARD_IMPORT_FORBIDDEN`. Ela mostra um `Alert` dizendo que o repositório está pronto e que um
  admin precisa criar o board, com o link do wizard para esse repositório (`routes.boards.createFor(fullName)`) e
  um botão de copiar. Sem o botão "Criar board".

### 5.2 Rotas e estado

A página continua `boards/(pages)/new/page.tsx` sem prefetch. O passo sai da URL e do servidor, nunca de estado
local, para sobreviver a reload e à volta do GitHub:

- sem `repository` → passo 1 (aba "Com o App" por padrão; `?tab=link` abre "Colar link");
- `state` (Setup URL) sem `repository` → `router.replace(routes.boards.createFor(state))` depois da regex;
- `repository` → verificação; aprovada, detecção: `ready` → passo 2 de hoje (ler o `board.yml`) com "Continuar";
  `needs_setup` → formulário; `in_progress` → andamento;
- `repository` + `step=create` → passo 3; com `canCreateBoard` falso, o estado "sem permissão" da seção 5.1;
- `repository` de quem é maintain com detecção `ready` (o `board.yml` já está na base, mas não há board) → vai
  direto ao estado "sem permissão" do passo 3, sem passar pelo `GET /boards/preview`;
- andamento em `merged` → invalida `preview(repository)` e mostra "Continuar" para o passo 3.

`TOTAL_STEPS` (`NewBoardClient.tsx:32`) passa a 3; `WizardSteps` ganha `prepare` e `create`.

### 5.3 Árvore de arquivos

```
boards/
  (hooks)/
    useVerifyRepository.tsx         fetchRepositoryVerification + useVerifyRepository(repository)
    useRepoSetupDetection.tsx       fetchRepoSetupDetection + useRepoSetupDetection(repository)
    useFindRepoSetupById.tsx        findRepoSetupById + useFindRepoSetupById(id), refetchInterval 3 s ativo / 10 s em ready
    useRepoSetupCrud.tsx            open, retry, merge, skipAdaptation (mutations, setQueryData no detail)
  (components)/
    RepositoryStepTabs.tsx          Tabs "Com o App" / "Colar link"
    RepositoryLinkForm.tsx          RHF: um HookFormInput + "Verificar"; resultado e "Instalar o App"
    RepoSetupDetectionList.tsx      checklist "O que o board encontrou"
    RepoSetupForm.tsx               cards "Board" e "Etapas"
    repoSetupFormFields.tsx         defaults a partir da detecção, opções de modelo e esforço
    RepoSetupPreview.tsx            Tabs board.yml / Skills / Arquivos / Colunas
    RepoSetupFileList.tsx           status por arquivo + escolha manter/usar do preset
    RepoSetupProgress.tsx           linha do tempo, ações e erros
    CreateBoardStep.tsx             passo 3
  (pages)/new/NewBoardClient.tsx    orquestra os três passos
```

`queryKeys` (`apps/app/shared/lib/queryKeys.ts:11`), em `boards`: `setupVerify(repository)`,
`setupDetection(repository)`, `setupDetail(id)`.

### 5.4 Formulário

Schema: `repoSetupOptionsSchema` do contrato (o mesmo que a API usa). Preview ao vivo com `useWatch`: o cliente
aplica as opções ao modelo do `board.yml` vindo da detecção, valida com `parseBoardConfig` e mostra as issues.

| Campo | Componente | Default |
|-------|------------|---------|
| `name` | `HookFormInput` | nome do repositório |
| `baseBranch` | `HookFormInput` | `defaultBranch` |
| `branchPattern` | `HookFormInput` | `feat/{slug}` |
| `backlogSource` | `HookFormRadioGroup` (`specs` / `manual`) | `specs` |
| `specAuthoring` | `HookFormSwitch` (só com `specs`) | ligado |
| `adapt` | `HookFormSwitch` | `!stackMatchesAgentBoard` |
| `install` | `HookFormInput` | comando detectado ou vazio |
| `stages[i].enabled` | `HookFormSwitch` | todas ligadas |
| `stages[i].model` | `HookFormSelect` | o do modelo do preset |
| `stages[i].effort` | `HookFormSelect` | o do modelo do preset |
| `planApproval` | `HookFormRadioGroup` (none/optional/required) | `optional` (o do modelo) |
| `maxReworkLoops` | `HookFormSelect` de 0 a 5 | o do modelo |
| `choices[path]` | `HookFormRadioGroup` por arquivo existente | `keep` |

Limitação do contrato: a coluna Rascunhos existe em todo board (`boardLanes.ts:35`) e `specAuthoring` tem
default (`boardConfig.ts:93-105`). Desligar o switch tira o bloco `specAuthoring` do YAML e as entradas com
`when: { specAuthoring: true }`, mas não esconde a coluna. Ver Decisões.

## 6. Autorização e segurança

- Toda rota nova resolve o papel no servidor: instalação pelo JWT, papel pelo token de instalação, cache de 5 min
  (`github-permission-cache.ts:3`). O repositório e o `installationId` nunca vêm do corpo.
- Maintain prepara a PR e faz o merge pelo board (o GitHub permite merge a maintain). Criar o board continua
  exigindo admin (`canOwnBoard`, `board-import.ts:123`), e o modelo de papéis não muda (Pergunta 2). Nada muda
  em `resolveImportTarget` nem em `POST /boards`: a recusa com `BOARD_IMPORT_FORBIDDEN` continua sendo a proteção
  no servidor, e o `canCreateBoard` da verificação só decide o que a tela mostra.
- A aba "Com o App" continua listando só os repositórios em que a pessoa é admin (`listAdminRepositories`,
  `board-import.ts:199`). Quem é maintain chega ao preparo pela aba "Colar link".
- `installation_id` da Setup URL é ignorado; o `state` só escolhe qual repositório verificar.
- Conteúdo do preset e das skills é dado gravado no repositório, nunca instrução para a API. Os caminhos de
  destino passam por uma checagem: relativos, sem `..`, dentro de `.claude/`, `.kanban/`, `docs/`, `specs/` ou
  `CLAUDE.md`. O nome da skill do lock precisa casar com `^[a-z0-9-]+$`.
- Nada vai para a base: a escrita só cria `refs/heads/chore/agent-board-setup`, que não pode ser branch protegida.
- O token de instalação não sai da API; o run de adaptação usa o token do run (`mintRunToken`), como os outros.
- Egress novo da API: `raw.githubusercontent.com`. Não usa `codeload.github.com`: o tarball do `impeccable`
  traria o repositório de 1 GB para dentro da função.

## 7. Testes

| Nível | O que prova |
|-------|-------------|
| Contrato (Vitest) | `presetManifestSchema` e `skillsLockSchema` aceitam o manifesto e o lock da v1.0.0 (fixture copiada) e recusam caminho com `..` |
| Contrato | `planSetupFiles`: `when` por etapa e backlog, existentes com `keep`/`preset`, comando existente com seção marcada/ausente/sem marcador, skills existentes intocadas, contagens do rodapé |
| Contrato | `repoSetupMerge`: inserção antes do primeiro `## ` igual ao kit, `CLAUDE.md` com e sem o título, mescla do `settings.json` sem duplicar |
| Contrato | `applySetupOptions` + `renderSetupBoardYaml`: etapa desligada some e `onRework` não aponta para ela; aprovação, voltas, install; YAML gerado passa no `parseBoardConfigYaml` e traz a tag no topo |
| API, lib | `skill-refs.ts` com os mesmos casos do script Python (skill ausente, bloco sem fim, bloco aninhado) |
| API, lib | `setup-writer`: texto em `content`, binário em blob, `mode` executável, pausa entre pedidos (timer falso), retomada a partir de `skillsDone`, skill sem `SKILL.md` → `failed` com o nome |
| API, lib | `repo-detection`: lockfile → comando, árvore truncada → leitura por caminho, `stackMatchesAgentBoard` |
| API, rota (`vi.mock` do guard e do client) | `verify`: link inválido 400, App ausente com `installUrl`, sem `GITHUB_APP_SLUG` com `installUrl: null`, papel `write` → `REPO_SETUP_ROLE_TOO_LOW`, `none` → `GITHUB_REPOSITORY_NOT_ACCESSIBLE` |
| API, rota | `POST /boards/setup`: 202, `ALREADY_CONFIGURED`, `IN_PROGRESS`, `CONFIG_INVALID`, `PRESET_NOT_CONFIGURED` com env vazia |
| API, rota | `GET /boards/setup/[id]`: retoma com lease vencido; `ready` + PR mergeada → `merged`; `merge` fora de `ready` → 409 |
| API, webhook | PR fechada com merge num repositório sem board e com `repoSetup` → `merged` e `handled: true`; instalação diferente → ignorada |
| API, runner | claim de run `setup` monta o job sem board; `complete_stage` de setup vai a `checking`; `bumpBoardInTransaction` não roda com `boardId` vazio |
| Runner | `job.ts` aceita `setup`; prompt `--board <setupId>` |
| App, hook | `useFindRepoSetupById` para o polling em estado terminal |
| App, componente | `RepoSetupForm` desliga "Escrever specs" com origem `manual`; issues do preview bloqueiam o botão |
| API, rota | `verify` com papel `maintain` devolve `access` preenchido e `canCreateBoard: false`; com `admin`, `true` |
| App, componente | `CreateBoardStep` com `canCreateBoard` falso mostra o aviso e o link, não chama o preview e não mostra "Criar board" |

Sem teste com emulador: nenhuma consulta nova depende de índice e a coleção não muda as rules.

## 8. O que o `/test` vai percorrer

Ambiente: emulador com o client fake do GitHub (`github-fake-client.ts`) e o preset de fixture.

1. Passo 1, aba "Colar link": `foo` (link inválido), `owner/inexistente` (App ausente), repositório do fake com papel
   `write` (papel baixo), repositório com papel `maintain` (aprovado). O fake precisa expor esses casos.
2. Volta da Setup URL: abrir `/pt-br/boards/new?installation_id=1&setup_action=install&state=owner/repo` e conferir
   que o wizard verifica o repositório do `state`.
3. Passo 2 com repositório sem pipeline: checklist, formulário, preview nas quatro abas, erro ao apagar o `{slug}`
   do padrão de branch, arquivo existente com "manter o meu".
4. Abrir a PR: andamento até `ready` (adaptação desligada), "Fazer merge", passo 3, "Criar board".
5. Falha de skill no fake → mensagem com o nome da skill e "Tentar de novo".
6. Repositório já com `board.yml` → fluxo de hoje com "Continuar" para o passo 3.
6a. Mesmo percurso com uma conta maintain: prepara a PR e faz o merge; no passo 3 vê o aviso de que um admin
    precisa criar o board, com o link, e nenhum botão "Criar board". A mesma conta, num repositório que já tem
    `board.yml`, cai direto nesse aviso.
7. Temas claro e escuro, 390 px e desktop no passo 2 (formulário + preview empilham no mobile).

Fatia 4 no `/test`: com runner local, run `setup` entra na fila, "Seguir sem adaptar" aparece sem runner. A
adaptação real num repositório do GitHub fica como verificação manual (o `/adapt-pipeline` ainda não rodou em
repositório real, risco da spec).

## 9. Critérios de aceite (resumo; o `/test` gera no formato §9.1)

- Link inválido, sem acesso, App ausente e papel baixo mostram mensagens distintas.
- "Instalar o App" abre o GitHub; a volta pela Setup URL retoma a verificação do repositório certo.
- Repositório sem `board.yml` mostra detecção, formulário e preview; o YAML gerado é válido no cliente e no servidor.
- Arquivo existente não é sobrescrito sem escolha; comando existente só ganha a seção; skill existente fica igual.
- A PR sai em rascunho na `chore/agent-board-setup`, num commit, com as 25 skills e o lock.
- Skill que não baixa impede a PR e aparece pelo nome.
- A PR só sai de rascunho com a checagem aprovada.
- Merge pelo board ou pelo GitHub avança o wizard; o passo 3 cria o board.
- Maintain prepara a PR e faz o merge, mas não cria o board: o passo 3 pede um admin e a API continua recusando
  com `BOARD_IMPORT_FORBIDDEN`.
- Sem `BOARD_PRESET_REF`, o wizard funciona como hoje e a API responde com `error.code`.

## 10. Blueprint

### 10.1 Contrato (`packages/kanban-contract/src/repoSetup.ts`)

```ts
export const PRESET_FILE_MODES = ["create", "section", "adapt", "lock"] as const;
export const REPO_SETUP_BRANCH = "chore/agent-board-setup";
export const REPO_SETUP_ADAPT_STAGE = { key: "adapt", command: "/adapt-pipeline", model: "opus", effort: "high" } as const;

const whenSchema = z.object({
  stage: z.string().optional(),
  backlog: z.enum(["specs", "manual"]).optional(),
  specAuthoring: z.boolean().optional(),
}).strict();

const safePath = z.string().min(1).refine(isSafeRepoPath);

export const presetManifestSchema = z.object({
  version: z.literal(1),
  name: z.string(),
  pipeline: z.array(z.string()),
  files: z.array(z.object({
    from: safePath, to: safePath, mode: z.enum(PRESET_FILE_MODES),
    when: whenSchema.optional(), title: z.string().optional(),
  })),
  skills: z.object({
    own: z.array(z.object({ name: skillName, mode: z.enum(["create", "adapt"]), when: whenSchema.optional() })),
    lock: safePath,
  }),
});

export const skillsLockSchema = z.object({
  version: z.literal(1),
  skills: z.record(skillName, z.object({
    group: z.string(), repo: z.string().regex(OWNER_REPO), commit: z.string().regex(/^[0-9a-f]{40}$/),
    path: z.string(), license: z.string().optional(), include: z.array(z.string()).optional(),
    extra: z.record(z.string(), z.string()).optional(), requires: z.array(z.string()).optional(),
  })),
});

export const SETUP_STAGE_KEYS = ["analyze", "develop", "review", "test", "pr"] as const;

export const repoSetupOptionsSchema = z.object({
  name: z.string().trim().min(1),
  baseBranch: z.string().trim().min(1),
  branchPattern: z.string().includes("{slug}"),
  backlogSource: z.enum(["specs", "manual"]),
  specAuthoring: z.boolean(),
  adapt: z.boolean(),
  install: z.string().trim().max(500).nullable(),
  stages: z.array(z.object({ key: z.enum(SETUP_STAGE_KEYS), enabled: z.boolean(), model: modelAliasSchema, effort: effortSchema })),
  planApproval: stageApprovalSchema,
  maxReworkLoops: z.number().int().min(0).max(5),
});

export type SetupFileStatus = "new" | "section" | "adapted" | "existing" | "replaced" | "divergent";
export type SetupPlanItem =
  | { kind: "file"; path: string; status: SetupFileStatus; choosable: boolean }
  | { kind: "skill"; name: string; source: "own" | "lock"; group: string; status: "new" | "existing" };

export function planSetupFiles(input: {
  manifest: PresetManifest; lock: SkillsLock; detection: RepoDetectionFacts;
  options: RepoSetupOptions; choices: Record<string, "keep" | "preset">;
}): SetupPlanItem[];

export function applySetupOptions(template: unknown, options: RepoSetupOptions): unknown; // objeto para parseBoardConfig
```

`repoSetupYaml.ts` (exportado pelo subpath `@repo/kanban-contract/board-config-yaml`, que já carrega o `yaml`):
`renderSetupBoardYaml(config, presetRef)` com `stringify` e o cabeçalho
`# Gerado pelo agent-board com o preset <presetRef>.`

`repoSetupMerge.ts`: `locateBoardModeSection`, `insertBoardModeSection`, `appendTitledSection`,
`mergeClaudeSettings`. Puras, sem `yaml`.

`run.ts`: `RUN_KINDS = ["card", "discovery", "audit", "setup"]`; `RUN_TRIGGERS` + `"repo_setup"`.

### 10.2 SDK

`packages/sdk/src/types/board/repoSetup.ts`:

```ts
export type RepositoryVerificationDTO = {
  repository: { owner: string; name: string; fullName: string };
  installation: "installed" | "missing";
  installUrl: string | null;
  access: null | {
    repository: BoardRepositoryDTO;
    githubRole: GithubRepoRole;
    board: RepositoryBoardLink;
    canCreateBoard: boolean;
  };
};

export type RepoSetupDetectionDTO = {
  repository: BoardRepositoryDTO;
  status: "ready" | "needs_setup" | "in_progress";
  setupId: string | null;
  presetRef: string;
  manifest: PresetManifest;
  lock: SkillsLock;
  boardTemplate: string;                       // .kanban/board.yml do preset
  facts: RepoDetectionFacts;                   // caminhos, seções, skills existentes
  suggestedInstall: string | null;
  stackMatchesAgentBoard: boolean;
};

export type RepoSetupDTO = {
  id: string;
  repository: BoardRepositoryDTO;
  presetRef: string;
  status: RepoSetupStatus;
  progress: { step: RepoSetupStep; skillsDone: number; skillsTotal: number };
  branch: string;
  baseBranch: string;
  commitSha: string | null;
  pullRequest: { number: number; url: string; draft: boolean } | null;
  adaptation: { enabled: boolean; runStatus: RunStatus | null; queuedAt: string | null };
  checkProblems: string[];
  failure: { code: string; detail: string | null } | null;
  counts: { created: number; sections: number; kept: number; skills: number };
  createdAt: string;
  updatedAt: string;
};

export type OpenRepoSetupRequest = {
  repository: string;
  options: RepoSetupOptions;
  choices: Record<string, "keep" | "preset">;
};
```

`packages/sdk/src/actions/repoSetup/action.ts`, registrada em `client/index.ts` como `repoSetup`:

```ts
verify(repository: string): Promise<RepositoryVerificationDTO>            // GET  /boards/setup/verify
detect(repository: string): Promise<RepoSetupDetectionDTO>                // GET  /boards/setup/detection
open(body: OpenRepoSetupRequest): Promise<RepoSetupDTO>                   // POST /boards/setup
findById(id: string): Promise<RepoSetupDTO>                               // GET  /boards/setup/:id
retry(id: string): Promise<RepoSetupDTO>                                  // POST /boards/setup/:id/retry
merge(id: string): Promise<RepoSetupDTO>                                  // POST /boards/setup/:id/merge
skipAdaptation(id: string): Promise<RepoSetupDTO>                         // POST /boards/setup/:id/skip-adaptation
```

Ninguém quebra: tudo é adição. `RunKind` com `setup` exige tratar o caso novo nos `switch`/mapas exaustivos por
tipo (`runner-job.ts:13-17`, `session.ts:41-45`, `:64-80`); o typecheck aponta os outros.

### 10.3 Exemplo de verificação

`GET /boards/setup/verify?repository=acme/loja`

```json
{ "data": {
  "repository": { "owner": "acme", "name": "loja", "fullName": "acme/loja" },
  "installation": "missing",
  "installUrl": "https://github.com/apps/agent-board/installations/new?state=acme%2Floja",
  "access": null
} }
```

Erro: `{ "error": { "code": "REPO_SETUP_ROLE_TOO_LOW" } }` com 403.

### 10.4 Esqueleto do handler

```ts
// apps/api/app/(routes)/boards/setup/route.ts
export const maxDuration = 300;

export const POST = requireSessionApi(async (req, ctx) => {
  const body = await parseRequestJson(req);
  if (!body.ok) return body.response;
  const input = parseOpenRepoSetup(body.value);
  if (!input.ok) return input.response;

  const access = await resolveRepoSetupAccess(ctx.profile, input.value.repository);
  if (!access.ok) return access.response;

  const prepared = await prepareRepoSetup(access, input.value); // relê preset + detecção, gera e valida o board.yml
  if (!prepared.ok) return prepared.response;

  const setup = await repoSetupRepository.openForRepository(prepared.document, new Date());
  if (setup === "in_progress") {
    return Response.json({ error: { code: "REPO_SETUP_IN_PROGRESS" } }, { status: HTTP_STATUS.CONFLICT });
  }
  after(() => advanceRepoSetup(setup.id));
  return Response.json({ data: toRepoSetupDTO(setup) }, { status: HTTP_STATUS.ACCEPTED });
});
```

### 10.5 Documento no Firestore

```json
{
  "repository": { "installationId": 123, "owner": "acme", "name": "loja", "fullName": "acme/loja", "defaultBranch": "main", "private": true },
  "userId": "uid_1",
  "presetRef": "generic/v1.0.0",
  "options": { "name": "loja", "baseBranch": "main", "branchPattern": "feat/{slug}", "backlogSource": "specs", "specAuthoring": true, "adapt": true, "install": "pnpm install --frozen-lockfile", "stages": [], "planApproval": "optional", "maxReworkLoops": 2 },
  "choices": { "CLAUDE.md": "keep" },
  "status": "writing",
  "progress": { "step": "skills", "skillsDone": ["agent-browser", "caveman"], "skillsTotal": 20, "treeSha": "ab12...", "commitSha": null },
  "branch": "chore/agent-board-setup",
  "baseSha": "9f8e...",
  "headSha": null,
  "pullRequest": null,
  "runId": null,
  "checkProblems": [],
  "failure": null,
  "leaseUntil": "Timestamp",
  "prCheckedAt": null,
  "createdAt": "Timestamp",
  "updatedAt": "Timestamp"
}
```

`repo-setup.repository.ts` (estende `BaseRepository<RepoSetupRecord>` com `RepoSetupMapper`):
`openForRepository(doc, now)` (transação: recusa se ativo), `claimLease(id, now, ms)`, `saveProgress(id, patch)`,
`setStatus(id, status, patch)`, `deleteForRepository(fullName)`. O mapper normaliza `Timestamp` → ISO com
`normalizeFirestoreInstant`.

### 10.6 `GithubClient` (`github-client.ts:113`, `github-rest-client.ts`, `github-fake-client.ts`)

```ts
getRepositoryInstallation(owner: string, name: string): Promise<{ installationId: number } | null>; // JWT
getRepository(ref: GithubRepositoryRef): Promise<{ id: number; ownerId: number; defaultBranch: string; private: boolean } | null>;
getPublicRepositoryIds(owner: string, name: string): Promise<{ id: number; ownerId: number } | null>; // token de qualquer instalação
getBranchHead(ref: GithubRepositoryRef, branch: string): Promise<{ sha: string; treeSha: string }>;
getTree(ref: GithubRepositoryRef | PublicRepo, sha: string, options: { recursive: boolean }): Promise<{ entries: GitTreeEntry[]; truncated: boolean }>;
createBlob(ref: GithubRepositoryRef, base64: string): Promise<string>;
createTree(ref: GithubRepositoryRef, baseTree: string, entries: NewTreeEntry[]): Promise<string>;
createCommit(ref: GithubRepositoryRef, input: { message: string; tree: string; parents: string[] }): Promise<string>;
createBranchRef(ref: GithubRepositoryRef, branch: string, sha: string): Promise<"created" | "exists">;
```

`send` (`github-rest-client.ts:306`) já aceita GET, POST e PUT, que bastam. O timeout de 10 s por pedido
(`:27`) passa a 30 s só em `createTree` e `createBlob`, por causa do tamanho do corpo.

### 10.7 Pseudo-diffs

```diff
// apps/api/(shared)/lib/pull-request/pull-request-webhook.ts (handlePullRequestWebhook)
         const board = await boardRepository.findById(boardIdForRepository(parsed.repositoryFullName));
-        if (board === null || parsed.installationId === null || board.repository.installationId !== parsed.installationId) {
+        if (board === null) {
+            return applyToRepoSetup(parsed);   // closed+merged de PR de preparo; senão handled:false
+        }
+        if (parsed.installationId === null || board.repository.installationId !== parsed.installationId) {
             return { ok: true, handled: false };
         }
```

```diff
// apps/api/app/(routes)/runner/claim/route.ts
-    const board = await boardRepository.findById(claimed.run.boardId);
-    if (board === null) { ... BOARD_NOT_FOUND ... }
+    if (claimed.run.kind === "setup") {
+        const setup = await repoSetupRepository.findById(claimed.run.setupId ?? "");
+        if (setup === null) return notFound("REPO_SETUP_NOT_FOUND");
+        return Response.json({ data: { job: toRunnerJobForSetup(claimed.run, setup, claimed.token) } });
+    }
+    const board = await boardRepository.findById(claimed.run.boardId);
```

```diff
// apps/api/app/(routes)/boards/route.ts (POST, depois de createForRepository)
+    await repoSetupRepository.deleteForRepository(target.repository.fullName);
```

```diff
// apps/api/env.ts
+        BOARD_PRESET_REF: z.string().min(1).optional(),
+        GITHUB_APP_SLUG: z.string().regex(/^[a-z0-9-]+$/).optional(),
 ...
+        BOARD_PRESET_REF: process.env.BOARD_PRESET_REF || undefined,
+        GITHUB_APP_SLUG: process.env.GITHUB_APP_SLUG || undefined,
```

```diff
// apps/app/.../new/NewBoardClient.tsx
-const TOTAL_STEPS = 2;
+const TOTAL_STEPS = 3;
-const currentStep = selectedRepository ? 2 : 1;
+const currentStep = !selectedRepository ? 1 : searchParams.get("step") === "create" ? 3 : 2;
```

### 10.8 i18n

Em `packages/internationalization/translations/apps/app/pages/common/boards.ts`, dentro de `wizard`
(hoje `:60-141`):

```
wizard
  steps: + prepare "Preparar repositório", + create "Criar board"
  repository: + tabs { withApp "Com o App ({count})", link "Colar link" }
  link: label, placeholder, verify, verifying, invalid, notAccessible, roleTooLow,
        appMissing { title, description, install, installUnavailable }, installedNow, choose
  prepare:
    title, subtitle
    detection { title, found, partial, missing, items { boardYml, setupScript, boardModeRule, commands,
                commandsWithSection, agents, skills, docs, backlog } }
    preset { label "Preset agent-board {ref}" }
    form { boardCard, name, baseBranch, baseBranchHelp, branchPattern, branchPatternHelp, backlogSource,
           backlogManual, backlogSpecs, specAuthoring, adapt, adaptHelp, install, installDetected,
           installMissing, stagesCard, stageEnabled, model, effort, planApproval, approvalNone,
           approvalOptional, approvalRequired, reworkLoops }
    preview { tabs { yaml, skills, files "Arquivos ({count})", columns }, valid, errorCountOne,
              errorCountOther, skillGroups { base, design, stack, own }, usedBy }
    files { new, section, adapted, existing, replaced, divergent, keepMine, usePreset }
    issues { nameRequired, slugRequired, protectedBranch, stageRequired }
    footer { fixToOpen, summary "{created} novos · {sections} com seção adicionada · {kept} mantidos", back, open }
    unavailable
  progress:
    title, steps { files "{done} de {total} skills", commit, branch, pullRequest, adaptation, check }
    status { writing, adapting, checking, ready, merged, checkFailed, failed, closed }
    noRunner, skipAdaptation, retry, viewPr, merge, merging, waitingMerge, backToPrepare, continue,
    availableAfterMerge, mergedLine, readLine
  create: title, subtitle, columns, summary { baseBranch, branchPattern, backlog, planApproval, reworkLoops,
          install }, back, submit,
          adminRequired { title, description, copyLink, copied }
```

`apiErrors` (`translations/packages/shared/utils.ts`): os onze códigos da seção 4.8. Textos do protótipo onde
houver (ex.: `REPO_SETUP_ROLE_TOO_LOW` → "Você precisa ser admin ou maintain no repositório.").

### 10.9 Ordem de implementação e commits

Tudo na branch do card. Por fatia, sempre contrato → SDK → API → runner → app → i18n, com os gates verdes e os
commits da fatia feitos antes de abrir a seguinte:

1. Fatia 1: `kanban-contract` (nada) · `sdk` (`verify`, tipos) · `api` (client + fake, `repo-setup-access`,
   `install-url`, rota `verify`, env `GITHUB_APP_SLUG`) · `app` (abas, `RepositoryLinkForm`, Setup URL) · i18n.
2. Fatia 2: `kanban-contract` (schemas, `planSetupFiles`, `repoSetupMerge`, `applySetupOptions`,
   `renderSetupBoardYaml`) · `sdk` (`detect`) · `api` (`preset-source` + fixture, `repo-detection`, rota, env
   `BOARD_PRESET_REF`) · `app` (detecção, formulário, preview) · i18n.
3. Fatia 3: `kanban-contract` (estados, `REPO_SETUP_FAILURE_CODES`) · `sdk` (`open`, `findById`, `retry`, `merge`) ·
   `api` (repositório + mapper, métodos de escrita no client e no fake, `setup-writer`, `skill-refs`, rotas,
   webhook, `POST /boards`) · `app` (andamento, passo 3) · i18n.
4. Fatia 4: `kanban-contract` (`RUN_KINDS`, trigger, `REPO_SETUP_ADAPT_STAGE`) · `api` (run, claim, guard,
   `setup-tools`, orquestrador, rota `skip-adaptation`) · `runner` · `sdk` (`skipAdaptation`) · `app` · i18n.

Docs a atualizar na fatia correspondente: `docs/board/IMPORT.md` (caminho pelo wizard), `docs/board/ACCESS.md`
(Setup URL, quem prepara e quem cria), `docs/board/SCREENS.md`, `docs/SETUP.md` e `apps/api/.env.example`
(variáveis novas, fixture do preset no emulador), `kit/README.md` (o preset como caminho principal, o kit em
sincronia à mão).

### 10.10 Env e infra

| Variável | Onde | Valor | Ausente |
|----------|------|-------|---------|
| `BOARD_PRESET_REF` | `apps/api` (Vercel e `.env.example`) | `generic/v1.0.0` | Passo 2 igual ao de hoje; rotas de preparo respondem `REPO_SETUP_PRESET_NOT_CONFIGURED` |
| `GITHUB_APP_SLUG` | `apps/api` | slug público do App | Sem botão "Instalar o App"; mostra a instrução de hoje |

Infra fora do código:

- Setup URL do GitHub App: `https://<app>/pt-br/boards/new`, com "Redirect on update" ligado (adicionar um
  repositório a uma instalação existente também volta ao wizard).
- O App precisa assinar o evento `pull_request` (já assina, pelos cards) e manter `Contents` e
  `Pull requests: Read and write` (`docs/board/ACCESS.md:25-32`).
- Saída da API para `raw.githubusercontent.com`.
- Repositório de preset público e com a tag `generic/v1.0.0` publicada (conferido nesta análise).

## 11. Riscos

- A Git Database API aceita a escrita, mas o limite secundário (80 pedidos de conteúdo por minuto, 500 por hora)
  obriga a escrita pausada e limita uns cinco preparos por hora por instalação. A escrita retomável segura o caso
  de corte.
- Árvore com `content` de vários MB por pedido não tem limite documentado nas páginas lidas. O lote de 3 MB é
  conservador; se o GitHub recusar (413/422), o lote cai pela metade e tenta de novo.
- `suggested_target_id` e `repository_ids[]` sem documentação conferida (1.3).
- `get_card` recusado no run de preparo (4.7).
- O port do `check-skill-refs.py` pode divergir do script. O teste usa os mesmos casos, e o `/adapt-pipeline` roda
  a versão Python no fim.
- Os riscos da spec continuam: primeiro uso real do `/adapt-pipeline`, peso das skills de design, skill de terceiro
  que some, kit e preset divergindo.

## 12. Decisões tomadas sem você

1. **Branch da PR**: `chore/agent-board-setup` (recomendação da spec; o `branchPattern` só existe depois do merge).
2. **Onde a PR é montada**: na API, como a spec decide, com retomada por ponto salvo e `after()`. Descartei o runner
   para a escrita: a spec quer o caminho sem terminal e sem runner quando a adaptação está desligada.
3. **Download das skills**: árvore do commit pela API (um pedido por repositório de origem) + conteúdo por
   `raw.githubusercontent.com`. Descartei o tarball do `codeload`: o `impeccable` tem 1 GB de repositório para
   copiar uma pasta de 2,2 MB. Infra pede só `raw.githubusercontent.com`.
4. **Texto e binário**: texto em `content` na própria árvore, binário (68 de 695) como blob; pedidos de conteúdo um
   por vez com 750 ms de intervalo.
5. **Checagem de referências**: port em TypeScript na API, lendo a branch da PR; o `.py` vai para o repositório e o
   `/adapt-pipeline` roda a versão Python. Lista de skills do manifesto + lock em vez da lista fixa; varre só os
   arquivos do pipeline.
6. **Estado do wizard**: documento `repoSetup` por repositório, id `owner--name`; o passo sai da URL e do servidor.
   Apagado na criação do board.
7. **Guard**: `requireSessionApi` + instalação pelo JWT + papel pelo token de instalação a cada chamada; qualquer
   pessoa com maintain no repositório acompanha, tenta de novo e faz o merge, não só quem abriu.
8. **Verificação sem token da pessoa**: papel por `collaborators/{login}/permission` com o login do documento da
   pessoa (`profile.github.login`), como `resolveBoardAccess` já faz. App ausente e repositório inexistente
   ficam numa mensagem só, porque o JWT não distingue os dois.
9. **Setup URL**: `<app>/pt-br/boards/new`; o wizard usa o `state` e ignora o `installation_id`. Repositório marcado
   na instalação só quando é público.
10. **Env**: `BOARD_PRESET_REF` e `GITHUB_APP_SLUG` na API, com `||` para string vazia; o repositório do preset é
    constante no código. Sem a env, o wizard degrada para o de hoje.
11. **Webhook + polling**: o webhook `pull_request` avança o wizard e o `GET` do preparo consulta a PR a cada 15 s
    no máximo, para funcionar sem webhook (emulador, entrega perdida).
12. **Merge**: `squash`, com o `headSha` conferido.
13. **Adaptação**: run de tipo `setup` só no runner local da pessoa que abriu o preparo, `opus`/`high`; "Seguir sem
    adaptar" depois de 2 minutos sem runner.
14. **Mesclagem do `settings.json`**: mescla JSON (união da allow list e do hook), não anexo de texto, que quebraria
    o JSON. `CLAUDE.md` recebe o trecho no fim, como o `install.sh`.
15. **Arquivo existente**: escolha começa em "manter o meu" (menor impacto).
16. **Switch "Escrever specs pelo board"**: aparece só com origem `specs` e controla o bloco `specAuthoring` e as
    entradas `when: specAuthoring`. A coluna Rascunhos continua em todo board, porque o contrato não a desliga.
17. **Sem badges de prontidão por linha** na aba "Com o App" e **sem modal** antes do GitHub: o botão leva direto à
    página de instalação (o modal do protótipo simula a tela do GitHub).
18. **Detecção da stack**: `turbo.json` + `pnpm-lock.yaml` + `apps/api` + `apps/app` contam como a stack do
    agent-board; fora disso, a adaptação começa ligada.
19. **Aba "Com o App" para maintain**: a lista continua só com repositórios em que a pessoa é admin, como pede a
    spec ("a lista atual continua"). Maintain usa a aba "Colar link".
20. **Passo 3 de quem é maintain**: aviso com o link do wizard para repassar a um admin, sem chamar o preview do
    `board.yml` (que recusa maintain). Nenhuma mudança em `resolveImportTarget` nem em `POST /boards`.

## 13. Perguntas respondidas

Respondidas no card em 2026-12-17.

1. **Épico ou card único?** Resposta: **card único**, com as fatias da seção 0 como ordem de implementação e de
   commits. A recomendação era o épico. A seção 0 e a 10.9 já refletem a escolha: gates e commits por fatia, um
   `post_update` por fatia e saída com `failed` dizendo a fatia pendente se a etapa chegar perto do limite de
   turnos.
2. **Quem com maintain pode criar o board?** Resposta: **maintain prepara e faz o merge; admin cria o board**
   (a recomendada). O modelo de papéis fica como está (`roles.ts:20-25`, `docs/board/ACCESS.md:46`). As seções 5.1,
   5.2, 6, 7, 8, 9 e 10.8 trazem o estado "sem permissão" do passo 3 e os testes dele.
