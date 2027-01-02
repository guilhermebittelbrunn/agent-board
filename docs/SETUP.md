# Setup local & variáveis de ambiente

Como subir o agent-board do zero e o mapa **real** das variáveis de ambiente. A fonte de verdade de cada var é o `keys.ts` do pacote correspondente (validado por `@t3-oss/env-nextjs`) e o `env.ts` de cada app.

> Os `.env.example` de `apps/{api,app}` refletem **apenas** as vars usadas aqui (agrupadas e comentadas). Copie o de cada app para `.env` (ou `.env.local`) e preencha. Este documento detalha **como obter/usar cada uma**.

> 🚀 **Indo para produção?** Este documento cobre o ambiente local. Os passos que só existem fora do repo — publicar as rules do Firestore, ligar o login GitHub no domínio, ligar branch protection — estão em [`PRE-PRODUCTION.md`](PRE-PRODUCTION.md), em formato de checklist.

## Pré-requisitos

- Node `22.12.0` (`nvm use`) · pnpm `10.19.0`
- **JDK 21+** — para rodar os emuladores do Firebase (eles são JARs) e, por isso, também o `pnpm test`, que inclui a suíte contra emulador (`test:emulator`). `java -version` precisa dizer `21` ou mais; o `firebase-tools` recusa versões anteriores. No macOS: `brew install openjdk@21`. A fórmula é **keg-only**: o `brew` instala e não põe no `PATH`, então `java -version` continua respondendo a versão antiga (ou nenhuma) e parece que a instalação falhou. Aponte o `JAVA_HOME` na sessão antes de subir o emulador:

  ```bash
  export JAVA_HOME=/opt/homebrew/opt/openjdk@21   # Intel: /usr/local/opt/openjdk@21
  export PATH="$JAVA_HOME/bin:$PATH"
  ```

  Para não repetir a cada terminal, ponha as duas linhas no `~/.zshrc`.
- Contas: **Firebase** (Auth + Firestore) — necessária **para publicar**, não para desenvolver. Para desenvolver local, os emuladores substituem o Firebase (ver [Emulador do Firebase](#emulador-do-firebase-caminho-local-padrão)). Opcional: **Arcjet** (segurança), Google Analytics.

```bash
nvm use            # Node 22.12.0
pnpm install
```

## Variáveis por serviço

Cada var é lida pelo `keys.ts` indicado. Copie o `.env.example` de cada app para `.env.local` (ou `.env`) e preencha **apenas** o que está abaixo.

### Firebase — Auth (Admin, server) · pacote `@repo/auth` (`packages/auth/keys.ts`)
Usado pelos **dois** apps: `apps/api` (guards verificam o ID token) e `apps/app` (proxy/SSR verificam a sessão **e mintam** o session cookie e os custom tokens). Cada app precisa do service account.

| Var | Obrigatória | Onde obter |
|-----|-------------|-----------|
| `FIREBASE_ADMIN_PROJECT_ID` | sim* | Firebase Console → Project settings → Service accounts |
| `FIREBASE_ADMIN_CLIENT_EMAIL` | sim | idem (gerar chave privada de service account) |
| `FIREBASE_ADMIN_PRIVATE_KEY` | sim | idem — manter `\n` escapados; o código faz `replace(/\\n/g, "\n")` |
| `FIREBASE_WEB_API_KEY` | sim | Web API key (Identity Toolkit: leitura da conta no login com GitHub e login por senha no emulador). Faz fallback p/ `NEXT_PUBLIC_FIREBASE_API_KEY` |
| `FIREBASE_STORAGE_BUCKET` | **não** | Bucket do Cloud Storage (ex.: `<project-id>.firebasestorage.app`). **Chave do upload de arquivo**: vazia, `POST /files` responde `STORAGE_NOT_CONFIGURED` (503) e o painel mantém o campo de URL. Faz fallback p/ `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`. ⚠️ Exige plano **Blaze** — ver [`PRE-PRODUCTION.md`](PRE-PRODUCTION.md) |

\* `FIREBASE_ADMIN_PROJECT_ID` cai para `NEXT_PUBLIC_FIREBASE_PROJECT_ID` se omitido (mesmo projeto).

> ⛔ **A `apps/api` não sobe sem as três.** Para ela a service account não é só auth: é a credencial do **banco** (o Firestore é acessado pelo Admin SDK). `apps/api/instrumentation.ts` resolve a instância no boot: em produção, se faltar alguma, o processo imprime `[boot] <mensagem do firebase-admin>` e sai com código 1; fora de produção o erro é lançado no boot. Não há modo degradado.
>
> As três também são exigidas em **`pnpm --filter api build`**: `apps/api/env.ts` as declara como server vars
> obrigatórias e é importado por uma rota, então o build de produção falha com `Invalid environment
> variables` se elas não estiverem no ambiente de build (só `NODE_ENV=development` pula a validação).
> Considere isso ao configurar CI ou qualquer build fora da Vercel.

> ⚠️ **A service account é tudo ou nada.** `packages/auth/keys.ts` aceita o conjunto **inteiramente ausente** (um front que só precise de `FIREBASE_WEB_API_KEY`), mas rejeita um conjunto **parcial** como erro de env, nomeando as vars que faltam. Atenção ao caso de borda: como `FIREBASE_ADMIN_PROJECT_ID` cai para `NEXT_PUBLIC_FIREBASE_PROJECT_ID`, ter essa var pública configurada já torna o conjunto "não vazio" — então `FIREBASE_ADMIN_CLIENT_EMAIL` e `FIREBASE_ADMIN_PRIVATE_KEY` passam a ser exigidas. É o comportamento desejado (os dois apps precisam do service account), mas explica a mensagem se você configurar só a parte pública.

### Firebase — client (browser) · lido em `@repo/auth/client.ts` e providers
Usado por `apps/app` (sign-in no cliente, sessão).

`NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`, `NEXT_PUBLIC_FIREBASE_PROJECT_ID`, `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`, `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`, `NEXT_PUBLIC_FIREBASE_APP_ID`, `NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID` — todos em Firebase Console → Project settings → Your apps (Web).

> ⚠️ Em desenvolvimento, o client cai num app "mock" se faltar config (não quebra), mas auth real exige essas vars.

> 📦 **`NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` é também o interruptor do upload de arquivo** no `apps/app`:
> preenchida, o formulário mostra o seletor de arquivo e o host do bucket entra na política de imagem;
> vazia, ele mantém o campo de URL. Deve ter o **mesmo valor** de `FIREBASE_STORAGE_BUCKET` na `apps/api`.
> Ativação, permissões da service account e custo: [`PRE-PRODUCTION.md`](PRE-PRODUCTION.md).

### URLs entre os apps
| Var | App | Para quê |
|-----|-----|----------|
| `NEXT_PUBLIC_API_URL` | `app`, `api` | Base URL do `@repo/sdk`. Em dev: `http://localhost:3002`. **Sem isto o front não fala com a API.** |
| `NEXT_PUBLIC_APP_URL` | `app`, `api` | URL do painel. Na `api`, monta o link das mensagens do webhook do Discord; sem ela, saem sem link. |
| `CORS_ORIGIN` | `api` | **Lista de origens separada por vírgula** (`https://app.example.com`) autorizadas a chamar a API pelo browser. **Obrigatória em produção**: sem ela (ou com valor vazio) o processo da API imprime `[boot] CORS_ORIGIN is required in production…` e sai com código 1 (`apps/api/instrumentation.ts`). Fora de produção, vazia = `http://localhost:3000`. **Não existe coringa.** Requisição sem header `Origin` (servidor→servidor, prefetch RSC) passa sem cabeçalho de CORS, exceto escrita (`POST`/`PUT`/`PATCH`/`DELETE`) que leva o cookie `access-token` sem `Authorization`: essa recebe `403 AUTH_FORBIDDEN_ORIGIN`. Origem fora da lista também recebe `403 AUTH_FORBIDDEN_ORIGIN`. |

> ⚠️ **Deploy só pela branch `production`**: a Vercel só cria deploy a partir dela. O
> `git.deploymentEnabled` dos dois `vercel.json` desliga o deploy automático de qualquer outra branch,
> `main` incluída, então abrir, atualizar ou mergear uma PR na `main` não gasta deploy. As PRs dos cards se
> acumulam na `main` e uma PR `main → production` leva todas juntas num único deploy por projeto.
>
> O motivo é a cota do plano Hobby, de 100 deploys por dia na conta. Cada etapa do board dá push na branch
> do card, e cada push gerava um deploy em cada um dos dois projetos. O `ignoreCommand` cancelava o build,
> mas o deploy já tinha sido criado e contava na cota, até a Vercel responder
> `api-deployments-free-per-day`.
>
> A configuração vale para o commit que chega à Vercel. Uma branch criada antes dela continua gerando
> deploy até receber a `main`, o que o board faz no começo de cada etapa.
>
> Na Vercel, a branch de produção de cada projeto (`agent-board-app` e `agent-board-api`) tem de ser
> `production`: Settings → Environments → Production → Branch Tracking (no painel antigo, Settings → Git →
> Production Branch). Sem isso, o push na `production` vira preview e nada vai ao ar.
>
> O `ignoreCommand` continua como segunda trava: `scripts/skip-ci.js` só deixa buildar quando
> `VERCEL_ENV` é `production`, porque as credenciais do Firebase ficam só no ambiente Production. Para ter
> preview, configure o ambiente Preview com um projeto Firebase separado, libere a branch em
> `git.deploymentEnabled` e tire essa checagem dos dois scripts. O domínio efêmero (`*.vercel.app`) não está
> em `CORS_ORIGIN` e o browser será recusado: acrescente a origem do preview à variável do ambiente de
> preview e aos *Authorized domains* do Firebase.

### GitHub App do board · `apps/api/env.ts`
Só na `apps/api`. As três são opcionais até a ida a produção, e string vazia conta como ausente.

| Var | Para quê |
|-----|----------|
| `GITHUB_APP_ID` | ID numérico do App (página do App → About → App ID). |
| `GITHUB_APP_PRIVATE_KEY` | Chave privada `.pem` gerada no App, com as quebras de linha escapadas como `\n` (o código faz `replace(/\\n/g, "\n")`, igual à chave do Firebase). |
| `GITHUB_WEBHOOK_SECRET` | Segredo do webhook configurado no App. Valida o `X-Hub-Signature-256` de `POST /github/webhook`. |

Para o wizard preparar repositórios sem pipeline, a `apps/api` também lê `BOARD_PRESET_REF` (tag do preset no ai-tooling, ex.: `generic/v1.0.0`) e, opcionalmente, `GITHUB_APP_SLUG` (botão "Instalar o App"). A adaptação do pipeline depois da PR de preparo roda no runner local de quem abriu o preparo: sem runner ligado, o wizard oferece "Seguir sem adaptar" depois de 2 minutos. No emulador o cliente de exemplo guarda a escrita em memória e o run de adaptação espera um runner, como qualquer outro.

Sem `GITHUB_APP_ID` ou `GITHUB_APP_PRIVATE_KEY`, a API escolhe o cliente do GitHub assim
(`apps/api/(shared)/lib/github/github-app-config.ts`):

- emulador ligado (`FIRESTORE_EMULATOR_HOST` ou `FIREBASE_AUTH_EMULATOR_HOST` preenchido): três repositórios
  de exemplo da instalação `1`, dono `agent-board-demo`: `sample-app` (com `.kanban/board.yml` válido),
  `invalid-config` (com `onRework` apontando para etapa inexistente) e `no-kanban` (sem o arquivo). Todo
  usuário é `admin` neles;
- fora do emulador: sem cliente, e o código para quem chama é `GITHUB_APP_NOT_CONFIGURED` (503).

No emulador, o cliente de exemplo também abre a PR do card na etapa de PR (número derivado da branch, sem
estado) e recusa duas branches de propósito: `feat/qa-pr-permission` responde como um App sem
`Pull requests: write` (`GITHUB_APP_PERMISSION_MISSING`) e `feat/qa-pr-rejected` como o GitHub recusando a
PR (`GITHUB_PULL_REQUEST_REJECTED`).

Sem `GITHUB_WEBHOOK_SECRET`, `POST /github/webhook` responde `503 GITHUB_APP_NOT_CONFIGURED`. O boot
imprime uma linha `[github] …` para cada caso. Criar e instalar o App:
[`PRE-PRODUCTION.md`](PRE-PRODUCTION.md).

### Chave das credenciais da nuvem · `apps/api/env.ts`
Só na `apps/api`. Opcional, e string vazia conta como ausente.

| Var | Para quê |
|-----|----------|
| `CREDENTIALS_ENCRYPTION_KEY` | 32 bytes aleatórios em base64 (`openssl rand -base64 32`). Cifra a Fire URL e o token das tarefas agendadas que cada membro cadastra em "Minhas credenciais" e a URL do webhook do Discord de cada board. |
| `WEB_PUSH_VAPID_PRIVATE_KEY` | Chave privada VAPID (P-256, 32 bytes em base64url) que assina o push para os dispositivos; a pública sai dela. Opcional: sem ela a conta esconde a seção "Celular e aba fechada", a coluna "No celular ou navegador" e o horário de silêncio. Como gerar em [`PRE-PRODUCTION.md`](PRE-PRODUCTION.md). |
| `WEB_PUSH_SUBJECT` | `sub` do token VAPID, uma URL `https:` ou um `mailto:`. Opcional: cai para `NEXT_PUBLIC_APP_URL`. |
| `API_PUBLIC_URL` | Origem HTTPS pública da API, como a sessão na nuvem a alcança (`https://api.exemplo.dev`). Vai no texto de disparo como `apiUrl`. |
| `CRON_SECRET` | Segredo da rota `GET /cron/cycle-schedules`, o relógio diário que começa os ciclos agendados quando ninguém está com o board aberto e move os boards com execução ativa. Pelo menos 32 caracteres (`openssl rand -hex 32`). Opcional: sem ele a rota responde `503 CRON_NOT_CONFIGURED` e a agenda só dispara enquanto alguém lê o board. A Vercel manda `Authorization: Bearer <valor>` sozinha quando a variável existe no projeto. Ver [`PRE-PRODUCTION.md`](PRE-PRODUCTION.md). |

Com `FIRESTORE_EMULATOR_HOST` preenchido e a variável vazia, a API usa uma chave fixa de desenvolvimento, que só
serve para o projeto `demo-*`. Só o host do emulador de Auth não basta: os documentos cifrados moram no Firestore.
Fora do emulador e sem a variável, ou com um valor que não decodifica para 32 bytes (em qualquer ambiente), o cadastro da nuvem fica desligado: `PUT /boards/<id>/credentials/scheduled-tasks/<etapa>` responde
`503 CREDENTIALS_ENCRYPTION_NOT_CONFIGURED` e a tela mostra o aviso. Runners locais e disparos não mudam. O boot
imprime uma linha `[credentials] …` em cada caso, sem o valor.

A nuvem só é escolhida quando as duas variáveis existem (no emulador, a chave fixa vale, mas o executor de teste
atende antes e nunca chama a Anthropic). Sem `API_PUBLIC_URL`, a API sobe e as etapas rodam como antes. Ida a produção:
[`PRE-PRODUCTION.md`](PRE-PRODUCTION.md).

### Sessão · `@repo/auth/session`
| Var | App | Para quê |
|-----|-----|----------|
| `SESSION_COOKIE_DOMAIN` | `app` | **Vazio** salvo quando outro host do mesmo domínio registrável precisar da sessão (`example.com`). Nunca um public suffix (`vercel.app`). |
| `SESSION_COOKIE_MAX_AGE_DAYS` | `app` | Duração da sessão em dias (Firebase: ~0.0035–14). Default 5. |
| `SESSION_ABSOLUTE_MAX_AGE_DAYS` | `app`, `api` | Teto absoluto da sessão em dias, contado da autenticação original. Enquanto a aba está aberta o cookie é renovado; passado o teto a renovação é recusada com `AUTH_SESSION_EXPIRED` e o cookie é limpo. Default 30, grampeado entre `SESSION_COOKIE_MAX_AGE_DAYS` e 90. |

### Marca e metadata · `@repo/next-config` (`packages/next-config/brand.ts`) + `@repo/seo`
Todas opcionais. Vazias ou ausentes, valem os padrões neutros, e valor malformado conta como ausente. São
`NEXT_PUBLIC_*`, gravadas no bundle no build: trocar pede deploy novo.

| Var | App | Para quê |
|-----|-----|----------|
| `NEXT_PUBLIC_APP_NAME` | `app`, `api` | Nome na barra lateral, no painel de entrada e no `<title>`/Open Graph. Padrão `agent-board`. |
| `NEXT_PUBLIC_APP_LOGO_URL` | `app`, `api` | URL absoluta `https` e pública do logo (`http` só em `localhost`, `127.0.0.1` ou `[::1]`; qualquer outro `http` é descartado). A origem entra no `img-src` da CSP. Vazia: ícone genérico. |
| `NEXT_PUBLIC_APP_SUPPORT_EMAIL` | `app`, `api` | Endereço de suporte exibido pela marca. Opcional. |
| `NEXT_PUBLIC_APP_AUTHOR` | `app` | Autor e `publisher` na metadata. Vazio: o nome da marca. |
| `NEXT_PUBLIC_APP_AUTHOR_URL` | `app` | URL do autor na metadata. |
| `NEXT_PUBLIC_TWITTER_HANDLE` | `app` | `twitter:creator`. |

### i18n · `@repo/internationalization`
Um idioma só, `pt-br`. `NEXT_PUBLIC_DEFAULT_LOCALE` existe para quando outro idioma voltar; hoje qualquer valor diferente de `pt-br` é ignorado.

### Arcjet — segurança · pacote `@repo/security` (`packages/security/keys.ts`)
`ARCJET_KEY` (opcional para dev; recomendado em produção).

### Analytics (opcional) · `@repo/analytics`
`NEXT_PUBLIC_GA_MEASUREMENT_ID` (Google Analytics). Opcional; deixe vazio para desligar.

## Rodando

O caminho local padrão são **três comandos**, em dois terminais — sem conta no Google e sem tocar em dado real:

```bash
pnpm emulators   # terminal 1: Auth + Firestore + Storage emulados (deixe rodando)
pnpm seed        # terminal 2: popula o estado inicial
pnpm dev         # terminal 2: app (3000) e api (3002)
```

Detalhes, credenciais do seed e como sair do emulador: [Emulador do Firebase](#emulador-do-firebase-caminho-local-padrão).

```bash
pnpm --filter app dev             # só um app
```

Portas: `app` 3000 · `api` 3002 · emulador Auth 9099 · Firestore 8080 ·
Storage 9199 · UI do emulador 4001. O `emulators:start` também reserva **4400** (hub), **4500** e **9150** — não são
configuráveis pelo `firebase.json` e entram na conta de "porta ocupada derruba tudo".

## CI — GitHub Actions

O pipeline vive em [`.github/workflows/ci.yml`](../.github/workflows/ci.yml). São seis jobs:

| Job | Quando roda | Executa | Teto |
|-----|-------------|---------|------|
| `verify` | toda PR e todo push em `main` | `pnpm turbo run lint typecheck test test:emulator` | 15 min |
| `secrets` | toda PR e todo push em `main` | Gitleaks `8.30.1` sobre os commits novos (ver [Varredura de segredo](#varredura-de-segredo)) | 5 min |
| `audit` | toda PR e todo push em `main` | `pnpm audit --prod --audit-level=high` (ver [Auditoria de dependências](#auditoria-de-dependências)) | 5 min |
| `changes` | toda PR e todo push em `main` | decide se o diff alcança o produto (ver abaixo) | 5 min |
| `e2e` | quando `changes` diz que sim | `pnpm e2e` (ver [Testes E2E](#testes-e2e-playwright)) | 25 min |
| `coverage` | quando `changes` diz que sim | `pnpm coverage` e o resumo por workspace no sumário do job | 15 min |

| Item | Valor |
|------|-------|
| Dispara em | toda `pull_request` (qualquer branch alvo) e todo `push` em `main` |
| Node / pnpm | lidos do repositório: `.nvmrc` (`22.12.0`) e `packageManager` (`pnpm@10.19.0`) |
| Cache | store do pnpm, via `actions/setup-node` com chave no `pnpm-lock.yaml`; no `verify` e no `e2e`, os JARs do emulador (chave no `pnpm-lock.yaml` e no `firebase.json`); no `e2e`, também o Chromium do Playwright |
| Secrets | **nenhum** |
| Concorrência | execuções concorrentes na mesma ref são canceladas |
| Actions | pinadas pelo SHA do commit, com a versão em comentário (`@<sha> # v7.0.1`). O Dependabot (`.github/dependabot.yml`) atualiza SHA e comentário juntos, uma vez por semana |

O `changes` pula `e2e` e `coverage` numa PR que só mexe em `docs/`, `specs/`, `.claude/` ou arquivos `.md`.
Qualquer outro arquivo liga os dois, inclusive `packages/auth`, o `pnpm-lock.yaml` ou o `firebase.json`, que
quebram o login sem tocar `apps/`. Push em `main` roda sempre. Job pulado por `if` conta como sucesso para
check obrigatório, então exigir `e2e` não trava PR de documentação.

Consequências que valem entender antes de mexer:

- **O comando é o mesmo dos dois lados.** `pnpm turbo run lint typecheck test test:emulator` roda igual no
  seu terminal e no runner. Nada de lint só do diff no CI: isso reintroduz o "passa aqui, quebra lá".
- **`test:emulator` é o único gate que precisa de Java.** Por isso o `verify` instala o Temurin 21. Ele não
  entra no `build`, que depende só de `test`, então o deploy na Vercel continua sem Java.
- **`build` está fora de propósito.** `apps/api` exige `FIREBASE_ADMIN_PROJECT_ID`, `_CLIENT_EMAIL` e
  `_PRIVATE_KEY` para buildar; incluí-lo obrigaria a configurar segredos e um clone limpo deixaria de rodar
  o pipeline. O build continua sendo verificado onde ele roda de verdade: localmente e na Vercel.
- **`--frozen-lockfile` é um gate de graça.** Mexeu num `package.json` sem rodar `pnpm install`? A PR fica
  vermelha na instalação. Commite o `pnpm-lock.yaml` junto.
- **Repositório privado paga o `e2e` em minutos de Actions.** O `e2e` sobe emulador, dois servidores `next dev` e
  um navegador, e é o job de teto mais alto (25 min). O `verify` também sobe os emuladores de Firestore e
  Storage para o `test:emulator`, e o primeiro run baixa o JAR de rules do Storage. Repositório público não
  paga.

### Varredura de segredo

O job `secrets` baixa o binário do Gitleaks do release oficial e confere o SHA-256 contra o valor fixado no
próprio workflow, sem action de terceiro e sem chave de licença. Ele varre só os commits que a PR traz (ou
o push, na `main`), não o histórico inteiro: o histórico herdado do core já tem uma chave apontada pelo
secret scanning do GitHub, e uma varredura completa reprovaria o primeiro push.
Para subir de versão, troque `GITLEAKS_VERSION` e `GITLEAKS_SHA256` juntos, com o valor do arquivo
`gitleaks_<versão>_checksums.txt` do release. O Dependabot não enxerga esse download.

Para rodar localmente antes de abrir a PR, com o binário numa pasta temporária fora do repositório:

```bash
gitleaks git --redact --no-banner --log-opts="origin/main..HEAD" .   # commits da branch
git diff origin/main | gitleaks stdin --redact --no-banner           # o que ainda não foi commitado
```

Não há allowlist (`.gitleaks.toml`): com a configuração padrão, nenhum fixture do repositório dispara. Se
aparecer um falso positivo, marque a linha com o comentário `gitleaks:allow` ou ponha a impressão digital
do achado (o campo `Fingerprint` da saída com `--verbose`) num `.gitleaksignore` na raiz. Os dois são lidos pelo binário
sem configuração. Um segredo de verdade não se resolve assim: revogue a chave no provedor e reescreva a
branch antes do merge.

#### Nas sessões do runner

O runner local usa o mesmo Gitleaks antes de o agente commitar. O hook `PreToolUse` que já recusa commit em
branch protegida roda a varredura quando o comando é um `git commit` (o que vai entrar no commit, incluindo o
`git add` e o `-a` da mesma linha) ou um `git push` (os commits que nenhuma ref remota alcança ainda). Com
achado, o comando é recusado: o agente recebe arquivo, linha, regra e fingerprint, nunca o valor, e o card
recebe um aviso com a mesma informação. O falso positivo se resolve como acima, com `gitleaks:allow` na linha ou
a fingerprint num `.gitleaksignore`.

O Gitleaks é pré-requisito da máquina que roda o runner (`brew install gitleaks` no macOS; no Linux, o binário do
release com o SHA-256 conferido, como no job `secrets`); o runner não o instala. Sem ele no `PATH`, ou com um
Gitleaks sem o subcomando `git`, a etapa segue sem varredura e a nota de início do card diz isso. Se a varredura
falha ou passa de 40 s num commit, o commit passa e o card recebe um aviso; se o hook inteiro passa de 60 s (um
commit e um push na mesma linha, cada um perto do limite), o Claude Code libera o comando sem aviso. Só o clone do
card é varrido: um repositório que o agente criou fora dele passa direto. Para desligar, `secretScan.enabled:
false` no `board.yml`. O hook lê o texto do comando: alias, `sh -c` e script que chama git escapam, e o job
`secrets` do CI só vigia este repositório. A push protection do GitHub (Settings, Code security) completa a
defesa do lado do servidor nos repositórios importados.

### Auditoria de dependências

O job `audit` roda `pnpm audit --prod --audit-level=high`, que lê o `pnpm-lock.yaml` e não instala nada.
Reprova a PR com vulnerabilidade alta ou crítica numa dependência de produção. Como o comando consulta o
registro na hora, uma CVE publicada hoje pode deixar vermelha uma PR que não mexeu em dependência.

O caminho é atualizar a dependência. Quando não há versão corrigida, ou o alerta não se aplica ao uso que o
produto faz, registre a exceção em `pnpm.auditConfig.ignoreGhsas` no `package.json` da raiz, com uma chave
`audit-exception.<pacote>` no bloco `"//"` dizendo por que não se aplica e a data de revisão. O exemplo que
já está lá (`@grpc/grpc-js`) mostra o formato.

### Runbook — branch protection (ação manual no GitHub)

Workflow é arquivo versionado; **required check não é**. Um repositório novo herda `.github/workflows/` mas nasce sem
nenhuma proteção — o CI apenas sinaliza, e nada impede um push direto em `main`. Para que a verificação
bloqueie o merge, alguém precisa ligar isto **uma vez por repositório**:

1. Abra uma PR qualquer e deixe o workflow rodar ao menos uma vez — o GitHub só lista um check depois de
   tê-lo visto executar.
2. `Settings` → `Branches` → `Add branch ruleset` (ou `Add rule` no modelo clássico), alvo `main` e
   `production`. A `production` é a branch que a Vercel publica, e só recebe código por PR vindo da `main`.
3. Marque:
   - **Require a pull request before merging** — é o que fecha o push direto em `main`.
   - **Require status checks to pass before merging** e, na busca, selecione **`verify`**, **`e2e`**,
     **`secrets`** e **`audit`** (o `name:` de cada job). Um check só aparece na busca depois de ter rodado
     numa PR (passo 1). Não exija `changes` nem `coverage`: o primeiro só decide, o segundo é informativo. Se aparecerem checks com nome
     parecido, confira que vieram do workflow `CI`.
   - **Require branches to be up to date before merging** — evita o merge que passa isolado e quebra a
     `main` combinado com outro PR.
4. Deixe **Allow force pushes** e **Allow deletions** desmarcados.
5. Se o repositório usa administradores que também abrem PR, marque **Do not allow bypassing the above
   settings** — sem isso a proteção é uma sugestão.

Confira ao final abrindo uma PR com um erro deliberado (um `console.log` basta, o Biome trata como erro):
o botão de merge tem de ficar bloqueado.

> Enquanto isso não estiver ligado, a regra de nunca commitar em `main` depende de hook. Nas sessões do
> runner, o próprio runner aplica o hook com a lista `protectedBranches` do board, em qualquer repositório.
> Fora delas, vale só o hook local `.claude/hooks/block-protected-branch-write.sh`, que não existe num clone
> sem o ferramental de IA.

## Testes E2E (Playwright)

A suíte vive em `apps/e2e` e percorre, num Chromium de verdade e contra o emulador: a landing levando ao login,
login (chegada em `/boards`, senha errada, deep link com `?redirect=`, popup do GitHub servido pelo emulador) e as
seções da conta abertas pelo menu do avatar. Nas telas percorridas
ela roda o axe e falha em violação `critical` ou `serious`.

A suíte tem dois projetos. O `chromium` roda tudo em desktop. O `mobile` (Chromium com o perfil do Pixel 7 e
viewport de 390 × 844) roda só o fluxo que alguém precisa completar no celular: a landing e o login até `/boards`.
No celular, cada `expectAccessible` também reprova a rota que rola na horizontal (`scrollWidth` do documento
maior que o `clientWidth`, critério 1.4.10 da WCAG).

É rede de regressão. Ela não julga tema nem alinhamento (roda no tema claro, e o celular só a 390 px), então
não substitui a passada com `agent-browser` numa entrega de front-end.

### Rodar local

Precisa do JDK 21 no `PATH` (ver [Pré-requisitos](#pré-requisitos)) e, na primeira vez, do navegador:

```bash
pnpm --filter e2e exec playwright install chromium
pnpm e2e                          # sobe emulador + api/app, roda o seed e a suíte
pnpm --filter e2e e2e --project=mobile   # só os fluxos críticos a 390 px (mais o setup)
pnpm --filter e2e e2e:report      # abre o relatório HTML da última execução
```

O `pnpm e2e` sobe tudo sozinho e derruba ao terminar. As portas 3000 e 3002 precisam estar livres: a
suíte nunca reaproveita um `app` ou `api` já de pé, porque um `pnpm dev` aberto pode estar lendo o `.env`
local. Se uma delas estiver ocupada, o erro nomeia a porta. Para rodar mesmo assim, troque as portas da
suíte:

```bash
E2E_APP_PORT=3100 E2E_API_PORT=3102 pnpm e2e
```

Sem essas variáveis, valem 3000/3002. O emulador é a exceção: se já houver um no ar, a suíte usa esse.
Em qualquer caso o projeto `setup` roda o seed no começo, e o estado do emulador volta ao de
[Estado que o `pnpm seed` cria](#estado-que-o-pnpm-seed-cria).

#### Pilha de teste em portas próprias

Quando mais de uma etapa de teste roda na mesma máquina (dois cards em *Testando*, ou o `/test` ao lado do seu
`pnpm dev`), as portas fixas colidem. Os comandos abaixo sobem e derrubam uma pilha isolada, em portas livres
reservadas para o worktree:

```bash
pnpm stack:up                 # emuladores + api + app; imprime STACK_APP_URL, STACK_API_URL e os hosts
pnpm stack:down               # derruba só o que este worktree subiu e libera as portas
pnpm stack:run pnpm e2e       # reserva portas, roda o comando e libera no fim
pnpm stack:run pnpm test      # idem, para a suíte de emulador
```

`TEST_STACK_PORT_RANGE=41000-41099` limita a busca a uma faixa de pelo menos 8 portas; sem ela, o sistema
escolhe portas efêmeras. O comando gera `firebase.test-stack.json` na raiz e guarda o estado em
`.test-stack/`; os dois ficam no `.gitignore`. Cada execução usa o JDK 21 como o `pnpm emulators`.

A primeira execução é lenta: o `next dev` compila cada rota na primeira requisição, e o `setup` visita as
rotas da suíte antes dos testes para pagar esse custo uma vez só.

### Por que a suíte ignora o seu `.env`

O ambiente de cada servidor é montado a partir do `.env.example` do app (`apps/e2e/support/stackEnv.ts`).
Toda chave que só existe nos arquivos `.env*` locais vai vazia, as credenciais do Firebase e a `ARCJET_KEY`
vão vazias, e o bloco do emulador (`FIRESTORE_EMULATOR_HOST`, `FIREBASE_AUTH_EMULATOR_HOST`,
`NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST`, project id `demo-next-boilerplate`) é forçado. O `app` recebe
também `NEXT_PUBLIC_BOARD_REFETCH_MS=1000`, para o board reler os cards a cada segundo enquanto uma etapa
do executor de teste roda; fora do emulador essa variável é ignorada e o intervalo fica em 15 s. Como o Next lê
`process.env` antes dos arquivos, o valor vazio vence o do `.env`. Antes de subir qualquer servidor, a config
confere o resultado com a mesma regra do seed (`apps/api/scripts/emulatorTarget.mjs`) e recusa se ele puder
alcançar um projeto real.

### Evidência no CI

O job `e2e` publica o artefato `e2e-evidence` quando falha: `playwright-report/` (relatório HTML) e
`test-results/`, com trace, vídeo e screenshot de cada teste que falhou. O trace abre em
`pnpm --filter e2e exec playwright show-trace <trace.zip>` e mostra rede e console do momento da falha.

No CI, cada teste tem uma segunda tentativa, e um teste que só passa nela reprova o job
(`failOnFlakyTests`). O relatório marca esse teste como `flaky`, o que separa "quebrou" de "passa quase
sempre". Espera fixa (`waitForTimeout`) não entra na suíte: toda espera é asserção.

### Acessibilidade e a allowlist

A allowlist está vazia: toda violação `critical` ou `serious` do axe reprova a suíte. Exceção nova só entra
para defeito dentro de biblioteca de terceiros que o repositório não consegue corrigir, com link para o
problema na origem no campo `reason`. Defeito em componente do repositório se corrige no componente.

As exceções do axe ficam em `apps/e2e/a11y/allowlist.ts`. Cada entrada tem rota, regra, um seletor CSS
escrito à mão que o elemento precisa casar e o motivo. O seletor não é o que o axe imprime: aquele é montado
a partir de classes e ids gerados e muda a cada ajuste de estilo. Uma exceção cobre só aquela regra naquele
elemento daquela rota, então um campo novo sem rótulo na mesma tela continua reprovando.

Entrada que não casa mais nada aparece como anotação `a11y-stale-exception` no relatório, sem reprovar;
remova-a. Corrigiu o componente? Tire a exceção no mesmo PR. Violação `minor` e `moderate` não reprova e fica
no anexo JSON de cada teste.

## Cobertura

```bash
pnpm coverage                      # roda todos os workspaces numa execução só, com v8
node scripts/coverage-summary.mjs  # tabela markdown por workspace, a partir do resumo gerado
```

O `vitest.config.mts` da raiz lista os configs de `apps/*` e `packages/*` como `projects`. Relatório por
workspace não soma, então o número consolidado sai dessa execução única. A saída fica em `coverage/`
(`coverage-summary.json` e `index.html`). Arquivo que nenhum teste importa conta como 0%. `apps/e2e` roda os
próprios testes, mas fica fora da medição.

Não há limiar. O job `coverage` do CI publica a tabela no sumário da execução e o relatório como artefato,
e só falha quando um teste falha.

`@vitest/coverage-v8` está fixado em `4.0.3` porque exige exatamente a mesma versão do `vitest`. Quem
atualizar o `vitest` atualiza os dois juntos.

## Conductor (workspaces paralelos)

O repo traz [`.conductor/settings.toml`](../.conductor/settings.toml), então cada workspace novo já nasce
pronto para os agents rodarem typecheck, testes, lint e subir os apps:

| Config | Efeito |
|--------|--------|
| `file_include_globs` | Copia os gitignored necessários para o workspace: `apps/*/.env`, `.env` da raiz e os arquivos locais do Claude. **Sem os `.env`, o front não fala com a API e o Firebase não inicializa.** |
| `scripts.setup` | `pnpm install` na criação do workspace (root + `apps/*` + `packages/*`). |
| `scripts.archive` | Remove todo `node_modules` do worktree antes de arquivar (~2 GB por workspace). |
| `scripts.run_mode` | `nonconcurrent`: as portas são fixas nos scripts `dev` e os apps se referenciam por `NEXT_PUBLIC_*_URL`, então **um workspace roda de cada vez**. |
| `scripts.run.*` | Botão Run: `dev` (todos), `app`, `api`, `test`, `check`. |

⚠️ Conductor só passa a refletir o `settings.toml` **depois que ele chega à branch default no remoto**
(`origin/main`). Antes disso, para valer já: copie o arquivo para `.conductor/settings.local.toml` no
diretório raiz do repositório (`~/agent-board/`) — essa cópia é pessoal, não versionada, e tem
precedência. **Apague-a depois do merge**, ou ela continuará sobrepondo o arquivo compartilhado.

Para rodar dois workspaces em paralelo seria preciso parametrizar as portas (`$CONDUCTOR_PORT`) nos
scripts `dev` **e** nas URLs cruzadas de cada `.env` — hoje não é suportado.

## Firestore

- O modelo de dados (coleções `user`, `board`, `card`, …) é acessado **só** pela API, que se autentica com a service account via Admin SDK e por isso **ignora** as security rules. O arquivo de rules ([`firestore.rules`](../firestore.rules)) está escrito em `deny-all`. Contexto em [`docs/SECURITY.md`](SECURITY.md).
- ⛔ **Escrito no arquivo ≠ publicado.** Enquanto o `deploy` abaixo não rodar, qualquer pessoa com a chave pública do projeto lê e grava a base direto, ignorando os guards da API. Publicar é obrigatório em todo ambiente, inclusive dev.
- Provisione o Firestore no Firebase Console (modo de produção) e publique rules **e** índices:

```bash
npx -y firebase-tools@latest deploy --project <id> --only firestore:rules,firestore:indexes
```

- Os índices compostos das consultas atuais estão em [`firestore.indexes.json`](../firestore.indexes.json) e são cobertos por `apps/api/__tests__/firestoreIndexes.test.ts`. As listas paginadas e os resumos precisam deles no projeto real; o emulador serve as mesmas consultas sem índice. Se uma consulta nova responder `FAILED_PRECONDITION … requires an index`, a mensagem do Firestore nomeia o índice exato: acrescente a entrada ao arquivo e republique.

### Projeto alvo — sem `.firebaserc`

O repositório não versiona `.firebaserc`. Passe o projeto em todo comando com `--project <id>`; se quiser
um atalho local, `npx -y firebase-tools@latest use --add` grava um alias num `.firebaserc` que você mantém
fora do commit.

## Emulador do Firebase (caminho local padrão)

Os `.env.example` já vêm apontados para os emuladores. Copiando-os, o stack inteiro roda **local, offline,
sem conta no Google e sem tocar em dado real** — o service account do Firebase só é necessário para publicar.

```bash
cp apps/api/.env.example apps/api/.env
cp apps/app/.env.example apps/app/.env

pnpm emulators   # terminal 1 — deixe rodando; Ctrl+C encerra e descarta o estado
pnpm seed        # terminal 2
pnpm dev         # terminal 2
```

### Estado que o `pnpm seed` cria

Todas as contas usam a senha **`demo1234`**. O login por senha só existe no emulador: a tela mostra o
formulário sob "Acesso de teste (emulador)" quando `NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST` está
preenchido, e o servidor recusa senha fora dele (`403 AUTH_SIGN_IN_METHOD_DISABLED`).

Para entrar com GitHub no emulador, clique em "Entrar com GitHub": o popup é do próprio emulador. Em "Add
new account", preencha um e-mail novo e um "Screen name" no formato de login do GitHub (letras, dígitos e
hífen simples, até 39 caracteres); ele vira o `github.login` do perfil. Um e-mail que já existe no seed cai
em `auth/account-exists-with-different-credential`.

Sem GitHub App configurado, a API responde pelo cliente falso do emulador, que dá `admin` em todos os
repositórios de exemplo para qualquer login, menos estes, usados para testar membros e papéis:

| screen name | permissão nos repositórios de exemplo |
|-------------|---------------------------------------|
| `qa-maintainer` | `maintain` |
| `qa-writer` | `write` |
| `qa-reader` | `read` |
| `qa-outsider` | `none` |

A tabela mora em `SAMPLE_COLLABORATOR_ROLES` (`apps/api/(shared)/lib/github/github-sample-repositories.ts`).

O `sample-app` também tem um backlog em `specs/BACKLOG.md` (`SAMPLE_BACKLOG_FILES`, no mesmo arquivo). Um
"Sincronizar backlog" no quadro dele passa por todos os casos da sincronização:

| arquivo | status | o que acontece |
|---------------------------|--------|----------------|
| `specs/features/search-cards.md` | `approved` | Tarefas, posição 1. O corpo tem tabela, código, link relativo, link `javascript:`, uma linha `<script>` e uma imagem, para conferir o detalhe do card |
| `specs/features/slack-alerts.md` | `proposed` | Fica em "Não prontas" |
| `specs/features/keyboard-shortcuts.md` | `approved` | Tarefas, posição 2; sem `title`, o título vem do primeiro `# ` |
| `specs/features/legacy-export.md` | não existe | Aparece no aviso como arquivo não encontrado |
| `specs/features/broken-frontmatter.md` | sem `status` | Aparece no aviso como frontmatter inválido |
| `specs/features/dark-theme.md` | `approved` | Tarefas, posição 3 |
| `README.md` | sem frontmatter | Ignorado: não é spec |
| `../docs/features/fork-cleanup/spec.md` | `done` | Vai para Concluído; é como uma spec entregue continua achada depois de mudar de pasta |
| `specs/features/search-history.md` | `approved` | Fica em "Não prontas" até `search-cards` ser entregue; serve para marcar "Começar quando liberar" |

No cliente falso, mergear a PR de `feat/<slug>` na branch padrão faz `specs/features/<slug>.md` ser lido na base
com `status: done`, o que libera quem depende dele.
| `specs/features/fork-cleanup.md` | não existe | Link velho da mesma spec: não aparece no aviso |
| `specs/features/release-notes.md` | `proposed` | Fora do índice; é achada pela pasta e fica em "Não prontas" |

Enquanto nenhum agente escreve nos cards, a linha do tempo de um card é populada por um script à parte:

```bash
pnpm --filter api seed:timeline agent-board-demo--sample-app search-cards
```

Ele grava os eventos de `apps/api/scripts/fixtures/card-timeline.json` no card (atualizações, um artefato, duas
perguntas pendentes, um relatório de etapa com `<script>` e link `javascript:`, um evento de etapa que saiu do
`board.yml` e um comentário de outra pessoa) e abre as perguntas no card. O card precisa existir: sincronize o
backlog antes. O script não apaga nada; os ids são fixos, então rodar de novo reescreve os mesmos eventos e
reabre as perguntas. Ele usa a mesma trava do `pnpm seed`: sem os dois emuladores e um projeto `demo-*`, recusa
rodar. Não existe rota da API para isso.

Contra o emulador, a API usa um executor de etapas de teste: arrastar um card para uma etapa abre a confirmação, e
cada execução "termina" cerca de 3 segundos depois de começar, com sucesso, avançando o card até Concluído. Para
produzir outro resultado, escreva o roteiro do card antes de disparar:

```bash
pnpm --filter api fake-executor script agent-board-demo--sample-app search-cards needs_rework failed
pnpm --filter api fake-executor expire agent-board-demo--sample-app search-cards
```

`script` define o resultado das próximas execuções do card, na ordem (`success`, `needs_input`, `needs_rework`,
`failed` ou `silent`, que não responde e deixa o prazo vencer). Acabado o roteiro, as execuções voltam a terminar
com sucesso. `expire` põe no passado o prazo da execução viva do card; o quadro marca "Falhou" na próxima leitura, ou
em até cerca de um minuto se quem executa é um runner local.
A trava é a mesma do `pnpm seed`. Fora do emulador não há executor, e o quadro avisa que as etapas não podem ser
disparadas.

Para chamar as ferramentas dos agentes à mão (`/agent/tools/<ferramenta>` e `/mcp`, descritas em
[`board/CONTRACT.md`](board/CONTRACT.md)), dispare a etapa com o roteiro `silent`, para o executor de teste não
encerrar a execução no lugar do agente, e emita um token para a execução viva do card:

```bash
pnpm --filter api fake-executor script agent-board-demo--sample-app search-cards silent
# arraste o card para Análise no quadro e confirme; depois:
export KANBAN_RUN_TOKEN="$(pnpm --silent --filter api agent-token agent-board-demo--sample-app search-cards)"
curl -s -X POST http://localhost:3002/agent/tools/get_card \
  -H "Authorization: Bearer $KANBAN_RUN_TOKEN" -H 'content-type: application/json' \
  -d '{"cardId":"agent-board-demo--sample-app__search-cards"}'
```

O token sai uma vez, só no terminal; a execução guarda o hash dele. Não cole o token em arquivo versionado nem em
relatório: cite `kbr_<runId>_***`. `--expired` grava a validade no passado, para ver a recusa `AGENT_TOKEN_EXPIRED`.
A trava é a mesma do `pnpm seed`.

#### Eventos da PR no emulador

Com um card na etapa Aguardando PR (o `sample-app` de exemplo tem a etapa `pr` com `pullRequest`), o script
`github-webhook` manda à API local o evento que o GitHub mandaria, assinado. A API e o script precisam do
mesmo `GITHUB_WEBHOOK_SECRET`; gere um valor só para a sessão e exporte nos dois terminais, sem gravar em
arquivo:

```bash
export GITHUB_WEBHOOK_SECRET="$(openssl rand -hex 32)"   # no terminal da API, antes do pnpm dev, e neste
pnpm --filter api github-webhook agent-board-demo--sample-app search-cards comment
pnpm --filter api github-webhook agent-board-demo--sample-app search-cards checks-failure --app github-actions
pnpm --filter api github-webhook agent-board-demo--sample-app search-cards review-changes --login qa-pr-flow
pnpm --filter api github-webhook agent-board-demo--sample-app search-cards merged
```

Eventos: `merged`, `closed`, `reopened`, `comment`, `review-approved`, `review-changes`, `review-dismissed`,
`checks-success`, `checks-failure`, `synchronize`, `preview-pending`, `preview-success` e `preview-failure`. O
script lê o número da PR no card, imprime só o status e o corpo da resposta, e tem a mesma trava do
`pnpm seed`. `review-dismissed` dispensa a review guardada no card para o `--login`, `--review-id <n>` repete
uma review numa entrega nova e `--bot` assina a review com uma conta de bot.

#### Runner local com o agente de teste

O runner (`apps/runner`) roda etapas na sua máquina com `claude -p`. Para percorrer o caminho inteiro sem gastar a
assinatura nem tocar num repositório real, ele aceita um agente de teste e um repositório bare local:

```bash
TMP="$(mktemp -d)"
node apps/runner/scripts/fixture-repo.mjs "$TMP/repos"
# no app: abra um board, Configuração, Runners, "Gerar código"; depois:
pnpm --filter runner cli register <código> --api http://localhost:3002 --name qa-runner --home "$TMP/home"
pnpm --filter runner cli start --home "$TMP/home" --repo-base "file://$TMP/repos" \
  --agent-command "node apps/runner/scripts/stub-agent.mjs"
```

Com o runner ligado, arrastar um card para uma etapa faz o diálogo dizer "Roda no seu runner local.". O agente de
teste lê o card, posta um evento, commita um arquivo em `docs/features/<slug>/runner-smoke/` e faz push para o
repositório bare, e fecha a etapa. As variáveis `STUB_OUTCOME` (ou `STUB_OUTCOME_<ETAPA>`: `success`, `needs_input`,
`needs_rework`, `failed`, `none`), `STUB_TURNS`, `STUB_UNPUSHED` (`once` commita sem push e envia depois da primeira recusa do `complete_stage`; `always` nunca envia), `STUB_HANG=1` e `STUB_SESSION=1` (cada turno ganha texto, `Bash` com descrição e chamada de subagente, com um token do runner, um do GitHub e uma linha `API_KEY=` montados em tempo de execução para provar a máscara) mudam o comportamento dele. `STUB_LIVE=1` faz o agente esperar um comentário enviado pelo card (botão "Enviar ao agente agora") antes de fechar a etapa. Para o limite de turnos,
use `STUB_TURNS` acima do `maxTurnsPerStage` junto com `STUB_HANG=1`, senão o agente termina antes de o runner
encerrá-lo.

Duas travas impedem o modo de teste de tocar um repositório real: o runner recusa `--agent-command` sem
`--repo-base file://…`, e o agente de teste recusa push para remoto que não comece com `file://`. O token do runner
fica em `<home>/runners/<runnerId>.json` (`0600`); não copie para relatório, cite `kbl_<runnerId>_***`.

Fora do modo de teste, instale o comando uma vez por máquina. A tela **Configuração do board → Runners** mostra este
mesmo passo a passo, com uma aba por sistema, o comando de registro já preenchido e os problemas comuns de cada um. O
runner roda no macOS, no Linux e no Windows pelo WSL2. **O Windows nativo não é suportado**: `install-bin` e o
`agent-board-runner` recusam rodar ali e não gravam nada.

#### macOS

```bash
brew install git gh
touch ~/.zshrc && curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/master/install.sh | bash
# num terminal novo:
nvm install 22 && npm install -g pnpm@10
curl -fsSL https://claude.ai/install.sh | bash
# o instalador do Claude Code não mexe no PATH:
echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.zshrc && source ~/.zshrc
claude auth login
gh auth login --hostname github.com --git-protocol https --web && gh auth setup-git
git clone https://github.com/guilhermebittelbrunn/agent-board.git && cd agent-board
pnpm install && pnpm --filter runner install-bin
```

#### Linux

Os comandos são para Ubuntu e Debian. Em outra distribuição, instale os mesmos programas pelo gerenciador dela.
No Ubuntu 22.04, o `gh` do apt não aceita o `--git-protocol` do login abaixo; instale-o por <https://cli.github.com>.

```bash
sudo apt-get update && sudo apt-get install -y git curl gh
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/master/install.sh | bash
# num terminal novo:
nvm install 22 && npm install -g pnpm@10
curl -fsSL https://claude.ai/install.sh | bash
# o instalador do Claude Code não mexe no PATH:
echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.bashrc && source ~/.bashrc
claude auth login
gh auth login --hostname github.com --git-protocol https --web && gh auth setup-git
# sandbox dos boards que o ligam:
sudo apt-get install -y bubblewrap socat
git clone https://github.com/guilhermebittelbrunn/agent-board.git && cd agent-board
pnpm install && pnpm --filter runner install-bin
```

#### Windows (WSL2)

No PowerShell como administrador, só para o WSL:

```powershell
wsl --install      # e reiniciar o computador
wsl -l -v          # a coluna VERSION precisa mostrar 2
wsl ~              # abre o Ubuntu na sua pasta pessoal
```

Daí em diante, tudo roda no terminal do Ubuntu, com os comandos do Linux. Clone dentro da pasta do Ubuntu
(`cd ~` antes do `git clone`), porque em `/mnt/c` o `pnpm install` fica lento. O serviço só roda enquanto o WSL estiver
aberto.

O instalador copia o runner para `~/.agent-board-runner/app` e cria o link `agent-board-runner` em `~/.local/bin`
(ou `~/bin`, ou `$PNPM_HOME`, o primeiro que estiver no `PATH`; `--dir` escolhe outro). Sem nenhum deles no `PATH`, o
link vai para `~/.local/bin` e o instalador imprime a linha que você precisa pôr no arquivo do shell; ele não edita o
arquivo. O comando passa a rodar de qualquer pasta, e trocar de branch no clone não mexe nos runners. Para atualizar,
rode `git pull && pnpm install && pnpm --filter runner install-bin`; terminais já abertos seguem na versão anterior até
serem reiniciados, e `agent-board-runner version` mostra o commit instalado.

O runner é da pessoa, não do board: ele roda o que ela dispara em qualquer board, e cada board tem o seu clone em
`~/.agent-board-runner/repos/<dono>/<repositório>`. Boards em paralelo pedem mais runners, não mais instalações.

```bash
agent-board-runner register <código> --api https://<api>   # o --api fica guardado para os próximos registros
agent-board-runner start                                    # em cada terminal, roda o próximo runner livre
agent-board-runner start --slots 2                          # um runner rodando até 2 etapas ao mesmo tempo (1 a 4)
agent-board-runner list                                     # runners desta máquina e quais estão rodando
agent-board-runner start --api http://localhost:3002        # só os runners registrados nessa API
agent-board-runner service install                          # deixa este runner como serviço (launchd/systemd)
agent-board-runner service install --slots 2                # o serviço roda até 2 etapas ao mesmo tempo
agent-board-runner doctor                                   # confere Claude Code, login, git, gh, Node e a máquina
```

`service install` grava um serviço de usuário para um runner já registrado: um LaunchAgent em
`~/Library/LaunchAgents/agent-board-runner.<id>.plist` no macOS, uma unit `systemd --user` em
`~/.config/systemd/user/agent-board-runner-<id>.service` no Linux. Ele sobe no login, volta se cair (no máximo uma
vez por minuto) e escreve em `<home>/logs/service-<id>.log`. Com mais de um runner na máquina, passe
`--runner <id ou nome>` e rode uma vez para cada. `service status` mostra o que está instalado, carregado e rodando;
`service uninstall` para o serviço e o remove, e a etapa em andamento é reportada como interrompida. O comando
recusa rodar do checkout (`pnpm --filter runner cli`) e recusa um runner que esteja aberto num terminal; pare o
`start` antes. No Linux, o `install` confere o systemd antes de gravar: sem systemd em execução, sem acesso ao systemd
do seu usuário (sessão aberta com `su` ou `sudo`) ou com o systemd desligado no WSL, ele sai com código 1, diz o que
fazer e não cria arquivo. No WSL, ligue o systemd com `systemd=true` na seção `[boot]` de `/etc/wsl.conf`, rode
`wsl --shutdown` no PowerShell e abra o Ubuntu de novo.

Além de Claude Code, login, `git`, `gh` e Node, o `doctor` avisa quando falta credencial do git para
`https://github.com` (o runner clona por HTTPS, então chave SSH não serve), quando faltam as ferramentas do sandbox,
quando o systemd do usuário não responde e quando o Node em uso no WSL é o do Windows. Esses avisos não mudam o código
de saída. A checagem da credencial diz que existe uma, não que ela vale.

O login interativo do Claude Code termina em poucos dias e o serviço não tem ninguém para entrar de novo. Antes do
`service install`, gere um token de um ano com `claude setup-token` e coloque o valor em
`~/.claude/settings.json`, no bloco `"env": { "CLAUDE_CODE_OAUTH_TOKEN": "<token>" }`. O Claude Code lê esse
arquivo não importa como foi aberto, então o serviço enxerga o token sem que ele vá para o plist ou para a unit.
Deixe o arquivo só para o seu usuário (`chmod 600 ~/.claude/settings.json`). O token vale para todo uso do Claude
Code nessa conta da máquina, não só para o runner. `agent-board-runner doctor` mostra o tipo de login que a máquina
usa, e a Configuração do board, em Runners, mostra o que o runner em execução enxerga.

O runner confere Claude Code, login, `git`, `gh` e Node ao subir, a cada 6 horas e depois de um intervalo de mais de
10 minutos entre dois polls, e manda o resumo no `claim`, sem token, e-mail ou organização. Sem Claude Code ou sem
login válido ele segue ligado mas não pega etapas, e o board o trata como sem runner disponível; entrar de novo com
`claude auth login` libera o runner sem reiniciar: a checagem volta a cada 5 minutos e roda no poll seguinte, que
com o runner parado acontece a cada 2 minutos, então a liberação leva até 7 minutos. Login interativo, `git` ausente e `gh` ausente ou
sem login são só avisos.

O serviço não herda o shell: ele grava o caminho do Node e o `PATH` do terminal em que o `install` rodou, e é por
esse `PATH` que acha `claude` e `git`. Trocou de versão do Node (nvm), atualizou o runner com `install-bin` ou mudou
o `PATH`? Rode `service install` de novo; o `status` avisa quando o Node gravado não existe mais. No Linux, a unit
de usuário só sobe depois do login, a menos que você rode uma vez `loginctl enable-linger <usuário>`; o `install` e o
`status` lembram disso quando falta.

Todos os runners de uma máquina ficam na mesma pasta (`--home`, padrão `~/.agent-board-runner`), com uma credencial
por runner em `runners/`. Cada `register` adiciona um runner, e o nome ganha um número quando o da máquina já está
em uso (`macbook-2`). Para rodar etapas ao mesmo tempo, o caminho mais simples é um runner só com
`start --slots <n>` (de 1 a 4; o padrão é 1): cada vaga pega o seu trabalho, no seu worktree, e o card de cada uma
vai até o fim sem esperar o outro. Também dá para registrar mais runners e abrir um `start` em cada terminal: o
segundo pega o runner que o primeiro não está usando, e um terceiro avisa que todos estão ocupados. As etapas rodam
em paralelo, o que consome o limite de uso da assinatura do Claude mais rápido. `--runner <id ou nome>` escolhe um runner específico. Clones, worktrees e logs são compartilhados, e uma
trava por repositório faz o clone e o `git fetch` rodarem um runner por vez. Um runner revogado no board tem a
credencial apagada da máquina no próximo `start`. A pasta antiga, com um único `config.json`, é convertida sozinha.

Quando uma etapa de card para no limite de turnos, o runner não apaga o worktree: ele fica em `worktrees/<id>` e o runner
grava uma marca em `kept/<id>.json` com o repositório e a hora. O board oferece "Continuar" por 72 horas, e a
continuação roda nessa mesma pasta. Passado o prazo, o runner remove a pasta e a marca no começo do próximo trabalho e ao
iniciar. "Rodar de novo" na mesma máquina também libera o worktree guardado. O worktree pode ocupar espaço de
disco (dependências instaladas) até lá.

O mesmo vale quando a etapa é cortada pelo limite de uso ou pelo prazo: a pasta fica e a execução seguinte continua
dela. Com pouco disco o runner para de pegar trabalho, mas continua apagando as pastas com mais de 72 h.

Cada linha do terminal leva o id curto do runner, o mesmo que o board mostra ao lado do nome em "Minhas
credenciais", e as linhas de uma etapa levam também o card e o id curto da run (`[spec-a · Xk2abc]`), para ler
várias etapas ao mesmo tempo. A etapa em andamento aparece ferramenta a ferramenta: os subagentes vêm recuados, as negações de
permissão são marcadas com `✗` e há uma linha de progresso por minuto. O stream completo da sessão fica em
`<home>/logs/<runId>.jsonl`.

| e-mail | para quê |
|--------|----------|
| `user@example.com` | a conta do login por senha, do E2E e do QA local |
| `user2@example.com` | uma segunda pessoa, para testar posse e o compartilhamento de um board |

As duas contas entram sem identidade do GitHub, então `/boards` abre vazio para elas. Para criar e abrir
boards no emulador, entre com GitHub pelo popup do emulador (abaixo).

**`pnpm seed` apaga e repovoa**: reset e seed são o mesmo comando, então rodá-lo duas vezes devolve
exatamente o mesmo estado, sem duplicata. O estado vive **só** nos emuladores e morre com o processo —
não há `--import`/`--export-on-exit` de propósito, para que o ponto de partida seja sempre o mesmo.

Essas credenciais são seguras porque não existem fora daqui: o seed **recusa rodar** se os hosts do
emulador não estiverem preenchidos, ou se o project id não começar com `demo-`.

### Por que `demo-next-boilerplate`

Os emuladores aceitam qualquer project id prefixado com `demo-` sem credencial nenhuma, e o Google nunca
emite um — é esse par que permite rodar sem conta. O id vai **na linha de comando** (`pnpm emulators` já
passa `--project`). O nome vem do core e foi mantido para não reescrever o seed, a suíte E2E e os testes de
emulador.

### Voltar para um projeto Firebase real

**Esvazie o bloco do emulador** nos dois `.env` (`FIRESTORE_EMULATOR_HOST`, `FIREBASE_AUTH_EMULATOR_HOST`,
`FIREBASE_STORAGE_EMULATOR_HOST`, `NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST`,
`NEXT_PUBLIC_FIREBASE_STORAGE_EMULATOR_HOST`, `NEXT_PUBLIC_FIREBASE_PROJECT_ID`) e preencha o service account
e as `NEXT_PUBLIC_FIREBASE_*`. Sem nenhuma dessas variáveis, o comportamento é exatamente o de antes de os
emuladores existirem — o código não tem default algum, quem é opinativo é o `.env.example`.

> ⚠️ **Trate o bloco como unidade.** Preencher metade — servidor emulado e navegador não, ou o contrário —
> coloca os dois lados em projetos Firebase diferentes: o login "funciona" e o perfil não é encontrado.
> É a falha mais provável ao sair do emulador.

### Armadilhas

- **A primeira execução precisa de internet.** O `firebase-tools` baixa os JARs dos emuladores na primeira
  vez (para `~/.cache/firebase/emulators/`). Da segunda em diante, funciona offline de verdade.
- **Precisa de JDK 21+.** Com Java 17 o `firebase-tools` recusa com `no longer supports Java version before 21`.
  Se você instalou pelo `brew`, a fórmula é keg-only e não entra no `PATH` sozinha: exporte `JAVA_HOME` e
  `PATH` antes de rodar `pnpm emulators` (ver [Pré-requisitos](#pré-requisitos)). Sem isso o `java -version`
  aponta para o JDK antigo e a mensagem sugere, erradamente, que o 21 não está instalado.
- **Porta ocupada derruba tudo.** Se a porta da UI (4001) ou qualquer outra estiver em uso, o
  `emulators:start` aborta inteiro, inclusive Auth e Firestore. O erro nomeia a porta; mude-a no bloco
  `emulators` do [`firebase.json`](../firebase.json).
- **`pnpm --filter api build` não funciona sob o emulador** — `apps/api/env.ts` exige os três
  `FIREBASE_ADMIN_*` fora de `development`. O caminho local é `pnpm dev`; o build continua exigindo
  service account, como já documentado acima.
- **O upload vai para o emulador de Storage.** Com `FIREBASE_STORAGE_EMULATOR_HOST` preenchido, a API grava
  no bucket `demo-next-boilerplate.appspot.com` do emulador, qualquer que seja o `FIREBASE_STORAGE_BUCKET`,
  e devolve links `http://127.0.0.1:9199/...` sem assinatura (o emulador não confere assinatura). O
  `NEXT_PUBLIC_FIREBASE_STORAGE_EMULATOR_HOST` do `apps/app` mostra o seletor de arquivo e libera esse host
  na política de imagem. Um `.env` copiado antes dessas variáveis continua com o comportamento anterior:
  Auth ou Firestore emulados sem o host de Storage deixam o upload desligado (`STORAGE_NOT_CONFIGURED`),
  porque um bucket real receberia objetos de verdade. Assinatura V4 e expiração do link só se provam
  contra um bucket real.
- **`pnpm emulators` antigo de pé quebra o `pnpm test`.** A suíte `test:emulator` reaproveita os emuladores
  que já estão rodando, mas só se Firestore (8080) **e** Storage (9199) responderem. Um `pnpm emulators`
  iniciado antes do Storage entrar no script responde só no 8080, e a suíte recusa com uma mensagem pedindo
  para reiniciá-lo. Com nenhum dos dois de pé, ela sobe os próprios emuladores e os derruba no fim.
