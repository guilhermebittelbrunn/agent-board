# Antes de entrar em produção

Passos que **não são código** e que nenhum teste, lint ou CI consegue cobrar. Cada um exige console de
provedor ou painel do GitHub. O repositório já faz a parte dele; estes itens são a configuração que falta.

> **Por que este arquivo existe.** O repo sobe, os testes passam e a UI funciona com estes itens pendentes.
> É isso que os torna perigosos: a ausência só aparece quando alguém é prejudicado por ela. O `/cycle` e o
> modo board escrevem aqui as pendências de infra que encontram, em vez de travar a entrega.

Marque o que fizer. O que estiver desmarcado é o que falta para o deploy ser honesto.

---

## ⛔ Bloqueadores

### 1. Projeto Firebase próprio

- [x] Projeto Firebase novo para o agent-board (Auth + Firestore), separado de qualquer produto
- [x] Service account do Admin SDK gerada e guardada nas variáveis da `apps/api` e da `apps/app` (`FIREBASE_ADMIN_*`)
- [x] App web registrado e configuração `NEXT_PUBLIC_FIREBASE_*` preenchida na `apps/app`
- [x] Emuladores esvaziados nos `.env` de produção (as quatro variáveis do bloco de emulador **vazias**)

O repositório não versiona `.firebaserc`: todo comando do `firebase-tools` leva `--project <id>`. Detalhe
das variáveis, uma a uma, em [`SETUP.md`](SETUP.md).

Num projeto recém-criado, a Cloud Firestore API vem desligada, e criar o banco responde 403 até ela ser
ligada com `gcloud services enable firestore.googleapis.com --project <id>`. A ativação leva alguns
minutos para propagar. A região do banco não muda depois de criada: escolha a mais próxima de onde a API
roda, porque é a API que conversa com o Firestore.

### 2. Publicar as rules e os índices do Firestore

- [x] `firestore.rules` publicado
- [x] `firestore.indexes.json` publicado

A `apps/api` acessa o Firestore pelo Admin SDK e **ignora** as rules, então publicar não quebra a API:

```bash
npx -y firebase-tools@latest deploy --only firestore:rules --dry-run --project <id>   # valida a sintaxe
npx -y firebase-tools@latest deploy --only firestore:rules,firestore:indexes --project <id>
```

Conferir depois de publicar: uma leitura direta com a chave pública deve devolver **403
`PERMISSION_DENIED`** ([`SECURITY.md`](SECURITY.md#verificar-que-o-furo-está-fechado)). Sem os índices
compostos, as listas respondem `503 PAGINATION_INDEX_MISSING` e os resumos `503 SUMMARY_INDEX_MISSING` —
nunca 500 —, e o emulador serve as mesmas consultas sem índice, então só o projeto real denuncia a falta.

⛔ **Ordem e rollback.** Publique as rules **depois** de a API estar no ar. O rollback correto é reverter o
código da API primeiro: republicar rules permissivas sem reverter reexpõe a base inteira.

### 3. `CORS_ORIGIN`

- [x] `CORS_ORIGIN` da `apps/api` com o host do painel em produção

Em produção, sem a lista, a API recusa subir (`[boot] CORS_ORIGIN is required in production…`). Não há
coringa. Detalhe em [`SECURITY.md`](SECURITY.md#cors-allowlist-sem-coringa).

### 4. Login com GitHub

- [x] OAuth App do GitHub criado (Settings → Developer settings → OAuth Apps → New OAuth App), com
      Authorization callback URL `https://<authDomain>/__/auth/handler`, onde `<authDomain>` é o
      `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` do projeto. É outro registro, separado do GitHub App do item 5
- [x] Firebase Console → Authentication → Sign-in method → GitHub ligado, com o Client ID e o Client
      Secret do OAuth App. O Client Secret fica só no Firebase, não vai para variável de ambiente
- [x] Email/Password e Google **desligados** no mesmo lugar
- [x] Domínio do painel em Authentication → Settings → Authorized domains

O app não tem papel global: toda conta com perfil usa as mesmas telas, e o acesso a cada board vem do papel
efetivo nele. Um perfil antigo com `type: "admin"` gravado entra normalmente; nenhum guard lê esse campo.

**Por quê.** A tela de login de produção só tem o botão "Entrar com GitHub". O popup é do Firebase, que
precisa do OAuth App para falar com o GitHub. A API lê o `login` da pessoa no próprio Firebase
(`accounts:lookup`) e grava em `user.github`; é esse login que a permissão por repositório vai usar.

**Sem isso.** A app sobe, o build passa e nada mais quebra, mas ninguém entra: o popup falha com
`auth/operation-not-allowed`, que a tela mostra traduzido. O código já recusa senha e Google fora do
emulador (`POST /auth/sign-in` e `/api/auth/session` respondem `403 AUTH_SIGN_IN_METHOD_DISABLED`, e a
API trata a credencial como anônima). Desligar os provedores no console é a primeira barreira; o código é
a segunda.

**Como verificar.**

1. Abrir `https://<painel>/pt-br/sign-in`: só o botão do GitHub e as duas notas, sem campo de e-mail.
2. Entrar pelo popup e abrir o menu de perfil: a segunda linha mostra `@<seu-login>`.
3. No Firestore, o documento `user` da conta tem `github.id` (só dígitos) e `github.login`.
4. Senha recusada no servidor:

   ```bash
   curl -s -X POST https://<host-da-api>/auth/sign-in \
     -H 'content-type: application/json' -d '{"email":"x@example.com","password":"qualquer"}'
   # esperado: {"error":{"code":"AUTH_SIGN_IN_METHOD_DISABLED"}}
   ```

5. Ainda não medido: se o Firebase de produção atualiza o `screenName` quando a pessoa troca de login no
   GitHub (o emulador atualiza). Para conferir, troque o login de uma conta de teste no GitHub, entre de
   novo e veja se `github.login` mudou. Se não mudar, o login fica parado no do primeiro acesso.

Se o popup voltar com "credenciais inválidas" e o Firebase não criar nenhuma conta, confira o Client
Secret. Na página do OAuth App, um secret que nunca autenticou continua marcado como "Never used". Um
Client Secret do GitHub tem 40 caracteres hexadecimais, e o GitHub só mostra o valor no momento em que
gera.

### 5. GitHub App do board

- [x] GitHub App criado na conta ou organização dona dos repositórios (Settings → Developer settings → GitHub Apps → New GitHub App). É um App próprio do board, separado do Claude GitHub App
- [x] Permissões de repositório: Metadata (read), Contents (read & write), Pull requests (read & write), Issues (read), Checks (read)
- [x] Subir **Contents** de `Read` para `Read and write` (Permissions & events → Repository permissions). O
  merge e o "Atualizar com a base" da PR dependem dela. Cada instalação tem de aceitar a permissão nova
  (Settings → Applications → Installed GitHub Apps → Review request); até lá os dois respondem
  `GITHUB_APP_PERMISSION_MISSING`. Risco e mitigação (instalação repositório a repositório, proteção na
  branch base) em [`docs/board/ACCESS.md`](board/ACCESS.md)
- [ ] Conferir que o token de instalação aceita a mutation GraphQL `markPullRequestReadyForReview` com
  `Pull requests: write` (a documentação do GitHub diz que sim; não medido)
- [x] Nenhum evento extra marcado. O `installation_repositories` chega a todo GitHub App sem precisar assinar
- [x] Conferir no App (Permissions & events → Repository permissions) que `Pull requests` está mesmo em
  `Read and write`. O item acima foi marcado antes de existir código que escrevesse no GitHub; até a
  `pr-flow`, nada mediu. Se precisar mudar, cada instalação tem de aceitar a permissão nova (a conta dona
  recebe o pedido em Settings → Applications → Installed GitHub Apps → Review request); até lá o card mostra
  `GITHUB_APP_PERMISSION_MISSING` e a API não responde 500
- [ ] Assinar os eventos `Pull request`, `Pull request review`, `Issue comment` e `Check suite`
  (Permissions & events → Subscribe to events). `Issue comment` depende de `Issues: read` e `Check suite`
  de `Checks: read`, já listadas. Sem eles a PR abre, mas o card não vê review, comentário, CI nem merge
- [ ] Conferir de ponta a ponta num repositório de teste com o kit: levar um card até Aguardando PR e ver a
  PR aparecer como rascunho com autor `<app>[bot]`; comentar e ver o `/mediate` na linha do tempo; em
  Advanced → Recent Deliveries do App, as entregas com `200` e `{"data":{"handled":true}}`; mergear e ver o
  card em Concluído. Também conferir se `check_suite.completed` do GitHub Actions chega ao App (a
  documentação diz que sim para quem tem `Checks: read`; não medido). Em repositório privado de conta Free o
  GitHub não aceita rascunho: o board abre pronta para review e avisa na linha do tempo
- [ ] Conferir num repositório de teste, com o webhook desligado: uma PR mergeada no GitHub leva o card a
  Concluído na leitura seguinte do board (a conferência cobre a entrega perdida); "Atualizar com main" cria o
  commit de merge e o CI roda de novo; "Fazer merge" aparece no GitHub como `<app>[bot]`
- [x] Webhook URL `https://<host-da-api>/github/webhook`, content type `application/json`, com um segredo gerado por `openssl rand -hex 32`
- [ ] Chave privada gerada no App (Credentials → Key pairs → New key), `.pem` baixado e guardado só no gerenciador de segredos
- [x] `GITHUB_APP_ID`, `GITHUB_APP_PRIVATE_KEY` (com as quebras de linha escapadas como `\n`) e `GITHUB_WEBHOOK_SECRET` nas variáveis da `apps/api` na Vercel. Nunca na `apps/app`
- [x] App instalado repositório a repositório, começando por um repositório de teste que já tenha o kit aplicado

O evento `member` fica de fora de propósito. O GitHub só oferece esse evento a um App com a permissão
Administration (read) do repositório, ou Members numa organização, e as duas dão acesso bem maior do que o
board precisa. Na API, o `member` só serve para limpar o cache de permissões
(`apps/api/(shared)/lib/github/github-permission-cache.ts`), que já expira em 5 minutos e vive na memória
de cada instância. Sem ele, um colaborador adicionado ou removido leva até 5 minutos para valer no board.

Por quê: é a credencial com que a API lista os repositórios, lê o `.kanban/board.yml` e consulta a
permissão de cada pessoa no GitHub, que limita o papel no board. Sem ele não há importação de board em
produção. As permissões de PR, Issues e Checks são usadas pela coluna Aguardando PR (spec `pr-flow`): o board abre
a PR com `Pull requests: write` e acompanha o card pelos eventos `pull_request`, `pull_request_review`,
`issue_comment` e `check_suite`. O `pull_request_review_comment` fica de fora porque cada comentário em
linha já chega dentro do `pull_request_review`, e assinar os dois dispararia o `/mediate` uma vez por
comentário.

Sem as variáveis, a API sobe e o build passa. O boot avisa uma vez (`[github] GitHub App is NOT
configured…` e `[github] GITHUB_WEBHOOK_SECRET is not set…`), `POST /github/webhook` responde `503
GITHUB_APP_NOT_CONFIGURED` e a API fica sem cliente do GitHub; as rotas que dependem dele (a importação
de board, quando entrar) respondem o mesmo código. Contra o emulador, a API usa três repositórios de exemplo (`agent-board-demo/*`) no
lugar do GitHub; isso nunca acontece fora do emulador.

Conferir depois de configurar:

1. O log de boot da API não tem mais nenhuma linha `[github] … NOT configured` nem `… is not set`.
2. Na aba Advanced do App, a entrega de `ping` aparece com resposta `200` e corpo `{"data":{"handled":false}}`.
3. Troque o segredo no App sem trocar na Vercel e reenvie uma entrega em Recent Deliveries: a resposta é
   `401` com `GITHUB_WEBHOOK_SIGNATURE_INVALID`. Depois volte o segredo.
4. Com a importação de board entregue (spec `board-import`), o repositório de teste aparece na lista e o
   `.kanban/board.yml` dele é lido.

Se a chave estiver mal colada (quebras reais em vez de `\n`, ou escapadas duas vezes), o log mostra
`[github] app-credentials-rejected` e as chamadas respondem `502 GITHUB_UNAVAILABLE`. A chave nunca vai
para o log.

---

## ⚠️ Fortemente recomendados

### 6. `ARCJET_KEY`

- [ ] `ARCJET_KEY` (começando com `ajkey_`) na `apps/api` e na `apps/app`
- [ ] Depois de uma semana de tráfego real, trocar `API_SHIELD_MODE` de `DRY_RUN` para `LIVE` (`packages/security/index.ts`)

Sem a chave, o limite de requisições é um no-op explícito e a API avisa uma vez no boot. Detalhe em
[`SECURITY.md`](SECURITY.md#limite-de-requisições).

### 7. Branch protection na `main` e na `production`

- [x] Exigir os checks `verify`, `e2e`, `secrets` e `audit` do CI antes do merge
- [x] Ligar, em Settings → Code security, Dependabot alerts, Dependabot security updates, secret scanning e push protection
- [x] Criar a branch `production` a partir da `main` e incluí-la no mesmo ruleset da `main`
- [x] Na Vercel, trocar a branch de produção dos dois projetos de `main` para `production`. Enquanto isso não
  acontecer, nada vai ao ar: os `vercel.json` desligam o deploy de qualquer outra branch (ver
  [`SETUP.md`](SETUP.md#urls-entre-os-apps))

O CI sinaliza e não bloqueia enquanto a proteção não existir. O `e2e` só aparece na busca do ruleset depois
de rodar numa PR, e é pulado (o que conta como sucesso) em PR que só mexe em documentação. O modo board
depende disto: um agente rodando sem supervisão nunca deve conseguir escrever direto na `main`. Passo a
passo em [`SETUP.md`](SETUP.md#runbook--branch-protection-ação-manual-no-github).

### 8. Restringir as chaves do Firebase

- [x] Chave do navegador (`NEXT_PUBLIC_FIREBASE_API_KEY`) com restrição por referenciador HTTP (`https://<painel>/*`, `https://<projeto>.firebaseapp.com/*`) e restrição de API (Identity Toolkit API, Token Service API)
- [x] Chave separada para `FIREBASE_WEB_API_KEY`, só com restrição de API

A chave do servidor não pode ter restrição de referenciador, porque a API chama o Identity Toolkit sem
`Referer`. Conferir sem `Referer`:

```bash
curl -s -o /dev/null -w '%{http_code}\n' -X POST -H 'Content-Type: application/json' -d '{}' \
  "https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=<CHAVE_DO_NAVEGADOR>"
```

A chave restrita responde **403**; **400** quer dizer que ela aceita chamada de qualquer origem.

### 9. Observabilidade

- [ ] Health check da plataforma apontado para `/health/ready` (responde `503` quando o Firestore não atende em 2 s)
- [ ] Um coletor de erro no `reportRequestError` (`onRequestError` dos apps), se quiser alerta em vez de log
- [ ] Retenção de log da plataforma conferida no painel do provedor

### 10. Índices, TTL e dados órfãos

- [ ] `firebase deploy --only firestore:indexes` no projeto de produção. O arquivo declara os índices de
      `user` (`reference_id` + `deletedAt`), de `card` (`boardId` + `updatedAt`) e os dois da central de
      notificações (`userId` + `createdAt` decrescente para a lista, `userId` + `readAt` para a contagem
      de não lidas) e o da Atividade do board (`boardActivity`: `boardId` + `createdAt` decrescente)
- [ ] A política de TTL em `notification.expiresAt` ativa no console (Firestore → Time-to-live). O deploy
      acima envia o `fieldOverrides` com `ttl: true`; confira se o console mostra a política como ativa,
      porque o Firestore leva um tempo para criá-la
- [ ] A política de TTL em `webhookDelivery.expiresAt` ativa no console, pelo mesmo deploy (ver
      "Expiração das entregas do webhook do GitHub" em Pendências registradas pelo pipeline)
- [ ] As políticas de TTL em `boardActivity.expiresAt` e em `cardEvent.expiresAt` ativas no console, pelo
      mesmo deploy. Só os eventos de ação de pessoa no card gravam `expiresAt`; comentários, perguntas e
      relatórios ficam sem prazo
- [ ] A política de TTL em `runSession.expiresAt` ativa no console, pelo mesmo deploy. Sem ela, os registros
      de sessão passam dos 30 dias e só o armazenamento cresce. O emulador não aplica TTL, então a exclusão só
      se confere em produção
- [ ] A política de TTL em `chatWebhookDelivery.expiresAt` ativa no console, pelo mesmo deploy. Sem ela, os
      registros de envio ao Discord passam dos 90 dias; a proteção contra mensagem repetida continua valendo
- [ ] Os índices de `entity` e os dois de `user` (`deletedAt` + `type`, `deletedAt` + `lastAccessAt`)
      apagados no console, ou com `--force` no deploy

Sem o índice de `boardActivity`, a página Atividade do board responde `PAGINATION_INDEX_MISSING` (503). Sem as
políticas de TTL em `boardActivity` e `cardEvent`, os registros passam dos 180 dias e ficam no banco: só o
armazenamento cresce. Sem os dois índices de `notification`, a lista do sino responde `PAGINATION_INDEX_MISSING` e a contagem
responde `NOTIFICATIONS_INDEX_MISSING`, os dois com 503. Sem a política de TTL, as notificações passam dos 90
dias e ficam no banco: a leitura não piora, porque a lista é paginada, mas o armazenamento cresce. Sem a política
em `webhookDelivery`, os identificadores de entrega passam dos 7 dias e ficam no banco; a deduplicação do
webhook continua funcionando, só o armazenamento cresce. Um deploy
sem `--force` não apaga índice que existe no projeto e saiu do arquivo; os antigos ficam na lista, sem custo
de leitura. Os documentos de `entity` e os campos `type` e `lastAccessAt` dos perfis também ficam no banco,
sem leitor. Limpá-los é um script avulso, fora do código do app.

### 11. Backup do Firestore

- [ ] Recuperação a um instante (PITR) ou export agendado ligado (os dois exigem faturamento ativo)
- [ ] Uma restauração de teste feita num banco separado

Boards, cards e execuções passam a morar no Firestore; backup que nunca foi restaurado não conta.
Referências: [PITR](https://docs.cloud.google.com/firestore/native/docs/pitr) e
[export e import](https://docs.cloud.google.com/firestore/docs/manage-data/export-import).

---

## Opcional

### 12. Cloud Storage — só se for usar upload de arquivo

- [x] Storage ativado no projeto (exige plano **Blaze**, ou seja, cartão). O `agent-board-prod-uluz` está no
  Blaze pela mesma conta de faturamento do `next-boilerplate-prod`, com alerta de orçamento de R$ 10. O
  bucket é `agent-board-prod-uluz.firebasestorage.app`, em `us-east1`.
- [x] `FIREBASE_STORAGE_BUCKET` (`apps/api`) e `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` (`apps/app`) com o mesmo
  valor na Vercel (Production). Só valem a partir do próximo deploy da `production`: a variável
  `NEXT_PUBLIC_` entra no build. O ambiente local continua no emulador.
- [x] Permissão da service account no bucket: a `firebase-adminsdk-fbsvc@…` já herda do projeto o papel
  `roles/storage.admin`, que cobre o `roles/storage.objectAdmin`. Não foi preciso binding novo.
- [x] Regras publicadas: o modo produção do console já grava `allow read, write: if false`, a mesma regra do
  `storage.rules`. O próximo `deploy --only storage` só troca os comentários.
- [x] Verificado que o objeto **não** abre sem assinatura: 403 em `storage.googleapis.com` e em
  `firebasestorage.googleapis.com`, tanto na listagem quanto no objeto.

Com o Blaze, o Firestore deixa de travar na cota gratuita (50 mil leituras e 20 mil gravações por dia) e
passa a cobrar o excedente. O alerta de orçamento só avisa por e-mail; não corta nada.

Sem as variáveis, o app sobe, `POST /files` responde `503 STORAGE_NOT_CONFIGURED` e os formulários mantêm o
campo de URL de imagem. A franquia gratuita do Cloud Storage só existe em `us-central1`, `us-east1` e
`us-west1`: criar o bucket em outra região cobra desde o primeiro byte.

```bash
gcloud storage buckets add-iam-policy-binding gs://<bucket> \
  --member="serviceAccount:<FIREBASE_ADMIN_CLIENT_EMAIL>" \
  --role="roles/storage.objectAdmin"
npx -y firebase-tools@latest deploy --only storage --project <id>
curl -s -o /dev/null -w '%{http_code}\n' "https://storage.googleapis.com/<bucket>/<objeto>"   # esperado 403
```

⛔ **Nunca conceda `allUsers` nem `allAuthenticatedUsers`** no bucket.

### 13. Marca

- [ ] `NEXT_PUBLIC_APP_NAME`, `NEXT_PUBLIC_APP_LOGO_URL` e `NEXT_PUBLIC_APP_SUPPORT_EMAIL`, se quiser algo além do padrão `agent-board`

---

## Pendências registradas pelo pipeline

O `/cycle` e o modo board acrescentam aqui o que exige infra externa ou julgamento seu (provedor, custo,
credencial), com o passo a passo e o que acontece sem ele. A primeira foi o GitHub App do board, que por
ser bloqueador ficou no item 5.

### Executor de etapas em produção (spec `orchestrator`, 2026-11-26)

**O que fazer:** registrar e ligar um runner local (spec `local-runner`) em "Minhas credenciais" de qualquer board.
Fora do emulador, ele é o único executor.

**Por quê:** o único executor implementado é o de teste, que simula o resultado e só existe quando a API fala com
o emulador (`isEmulated()`, o mesmo critério do cliente GitHub falso). Nenhuma variável de ambiente o liga.

**O que acontece sem ele:** para quem não tem runner online, o quadro mostra "Nenhum runner seu está online, então as
etapas não podem ser disparadas.", as colunas de etapa não aceitam card e `POST /boards/<id>/cards/<slug>/runs` responde
`503 RUN_EXECUTOR_UNAVAILABLE`. Mover para Tarefas e Concluído continua funcionando. Antes desta spec, arrastar para
uma etapa só mudava o card de coluna; isso deixou de existir.

**Como verificar:** `GET /boards/<id>` devolve `"executor": null` em produção para quem não tem runner online,
`"executor": "local"` para quem tem, e `"executor": "fake"` com `pnpm emulators` + `pnpm dev` sem runner.

### Tempo limite de etapa sem ninguém olhando o board (spec `orchestrator`, 2026-11-26)

**O que fazer:** decidir se vale pagar por um agendador quando os ciclos noturnos (spec `cycle-runs`) existirem.
Opções, todas com custo:

- Vercel Pro, com cron por minuto. No plano Hobby o cron roda no máximo uma vez por dia, com precisão de
  ±59 minutos ([Vercel, Usage & Pricing for Cron Jobs](https://vercel.com/docs/cron-jobs/usage-and-pricing),
  consultado em 2026-11-26).
- Firebase Blaze, com uma função agendada. Cloud Functions não existem no plano Spark
  ([Firebase pricing](https://firebase.google.com/pricing), consultado em 2026-11-26).
- Um agendador externo chamando uma rota protegida por segredo. A rota existe desde a agenda de ciclos: ver
  "Relógio da agenda de ciclos" abaixo.

**Por quê:** a API não tem worker. O que depende de evento (disparo, resultado, parada, resposta) roda no próprio
request. O que depende do relógio (o prazo de cada execução, o runner que parou de responder e a fila) roda quando
alguém lê o board, quando um runner de um membro consulta o board (`claim` ou heartbeat) e no cron diário
`GET /cron/cycle-schedules`. Com execução ativa, no máximo uma vez por minuto por board.

**O que acontece sem ele:** quem tem uma máquina com runner ligada está coberto. Sem runner de nenhum membro e sem
ninguém no board, uma execução vencida continua `running` até a próxima leitura ou até o cron diário; a tela pode
levar cerca de um minuto para mostrar o prazo vencido. Gatilho para reavaliar: execuções na nuvem travando fila sem
runner ligado, ou consumo diário acima de 25 mil leituras no painel do Firebase.

**Como verificar:** no emulador, `pnpm --filter api fake-executor script <boardId> <slug> silent`, disparar a etapa,
esperar o card ficar Rodando e rodar `pnpm --filter api fake-executor expire <boardId> <slug>`. O card continua
Rodando no Firestore até o quadro ser aberto ou um runner do membro consultar o board; aí vira "Falhou" com
"O agente não respondeu em 45 min.".

### Relógio da agenda de ciclos (spec `cycle-schedule`, 2026-12-09)

**O que fazer:**

1. Gerar um segredo com `openssl rand -hex 32` e criar `CRON_SECRET` nas variáveis do projeto da API na Vercel.
   A Vercel passa a mandar `Authorization: Bearer <valor>` em cada chamada do cron. Sem a variável,
   `GET /cron/cycle-schedules` responde `503 CRON_NOT_CONFIGURED`; com um segredo errado, `401 CRON_UNAUTHORIZED`.
2. Conferir que o deploy da API leu o `vercel.json`: ele traz um cron diário em `/cron/cycle-schedules`, às
   01:00 UTC (22:00 em São Paulo).
3. Decidir o relógio. Opções:
   - Plano Hobby: o cron roda uma vez por dia, em qualquer minuto da hora marcada
     ([Vercel, Usage & Pricing for Cron Jobs](https://vercel.com/docs/cron-jobs/usage-and-pricing), consultado em
     2026-11-26). Serve a um horário noturno único. A agenda deve usar um horário igual ao do cron ou até 3 horas
     antes dele.
   - Horários diferentes por board: um agendador externo gratuito chamando
     `GET /cron/cycle-schedules` com o header `Authorization: Bearer <CRON_SECRET>` a cada 15 minutos, ou Vercel
     Pro com cron por minuto.

**Por quê:** a API não tem worker. Com o board aberto, a leitura periódica da tela já começa o ciclo no horário.
Com ninguém olhando, só um relógio externo chama a rota.

**O que acontece sem ele:** a agenda dispara na primeira leitura do board depois do horário, até 3 horas depois.
Passadas as 3 horas sem leitura nem chamada da rota, o horário é registrado como perdido ("perdido, ninguém abriu o
board nem acionou o relógio a tempo" na Configuração) e nenhum ciclo começa fora de hora; o próximo horário segue
normal. A mesma rota move o relógio de todo board com execução ativa, depois das agendas, e responde contagens, nunca
dados de board.

**Como verificar:** `curl -H "Authorization: Bearer $CRON_SECRET" https://<api>/cron/cycle-schedules` responde
`{"data":{"boards":N,"fired":M,"moved":K}}` (`moved` são os boards com execução ativa varridos); sem o header,
`401`.

### Expiração dos prints (spec `run-data-retention`, 2026-12-16)

**O que fazer:**

1. Conferir que o `CRON_SECRET` do item "Relógio da agenda de ciclos" existe no projeto da API na Vercel. A rota
   usa o mesmo segredo; sem ele, `GET /cron/artifact-retention` responde `503 CRON_NOT_CONFIGURED`.
2. Conferir que o deploy da API leu o `vercel.json`: o cron novo é diário, em `/cron/artifact-retention`, às
   04:00 UTC.
3. Ter o Cloud Storage configurado (item 12). Sem bucket a rota responde `503 STORAGE_NOT_CONFIGURED` e não
   marca nada.

**Por quê:** os prints das etapas ficam no bucket para sempre. A rotina apaga os de cards que saíram do fluxo há
mais que `retention.imageDays` (padrão 90 dias), prints e imagens de comentário. A mesma rotina apaga o arquivo
enviado e não ligado a nada em 24 horas; como ela é diária, isso acontece entre 24 e 48 horas depois do upload.

**Aviso da primeira rodada:** não há backfill. Na primeira rodada em produção, todo card que saiu do fluxo há
mais de 90 dias perde os prints, no máximo 50 cards por dia. Quem quiser manter mais tempo põe
`retention.imageDays` no `board.yml` antes do deploy.

**Como verificar:** `curl -H "Authorization: Bearer $CRON_SECRET" https://<api>/cron/artifact-retention`
responde `{"data":{"boards":N,"cards":M,"images":K,"failed":0,"uploads":{"removed":R,"failed":0}}}`; sem o header, `401`.

### Token do agente no connector MCP da nuvem (spec `agent-contract`, 2026-11-26)

**O que fazer:** decidir, na spec `cloud-routines-runner`, como a sessão agendada na nuvem recebe o token da execução.
As duas saídas são passar o token no próprio disparo de cada execução ou trocar o header por OAuth no servidor MCP.
Dono: `cloud-routines-runner`.

**Por quê:** o servidor MCP `kanban` (`POST /mcp`) autentica cada chamada com um token que vale para uma execução só
e muda a cada disparo. Um connector configurado uma vez na conta costuma guardar uma credencial fixa, então não acompanha
essa troca. O runner local não tem o problema: ele põe o token numa variável de ambiente da sessão que abre. O connector
também precisa da API em HTTPS público.

**O que acontece sem ele:** nada quebra hoje. Nenhuma sessão na nuvem dispara etapas ainda, e as rotas do agente
respondem `401 AGENT_TOKEN_INVALID` a quem chega sem token.

**Como verificar:** com a API publicada, uma sessão agendada chama `mcp__kanban__get_card` do card que a disparou e
recebe `200`; a mesma chamada com o token de uma execução já encerrada recebe `409 AGENT_RUN_CLOSED` (ferramentas de
escrita e leitura) ou `{ "ignored": true }` (`complete_stage`).

### Custo de Firestore do polling do runner local (spec `local-runner`, 2026-11-26)

**O que fazer:** antes de deixar mais de um runner ligado o dia inteiro no plano gratuito, decidir entre espaçar o
polling (`pnpm --filter runner cli start --poll-interval 30`) e passar o projeto para o plano Blaze.

**Por quê:** cada polling do runner custa três leituras de documento: o guard lê o runner, e a transação do `claim`
relê o runner e faz a consulta de `run`s (uma consulta sem resultado também conta uma leitura). O último contato é
gravado no máximo a cada 30 segundos. Com o intervalo padrão de 10 segundos, um runner ocioso faz por dia:

| | Conta | Por dia |
|---|---|---|
| Leituras | 86.400 s / 10 s × 3 | 25.920 |
| Escritas | 86.400 s / 30 s | 2.880 |

Somam-se as leituras da tela: cada leitura do quadro agora consulta os runners de quem lê, para decidir se a etapa
pode ser disparada.

A cota gratuita do Firestore Standard é de 50.000 leituras, 20.000 escritas e 20.000 exclusões de documento por dia,
renovada por volta da meia-noite no horário do Pacífico, e vale para um banco por projeto
([Firestore quotas](https://firebase.google.com/docs/firestore/quotas), consultada em 2026-11-26). Um runner ocioso
usa cerca de 52% da cota de leitura (25.920 de 50.000), e dois runners ligados o dia inteiro passam dela antes de
contar uma leitura da tela.

**Quando reavaliar o intervalo:** ao registrar um segundo runner que fica ligado o dia todo, ou quando o painel de
uso do Firestore mostrar mais de 40.000 leituras num dia (80% da cota). Qualquer um dos dois pede `--poll-interval 30`
ou o plano Blaze antes do dia seguinte.

**O que acontece sem isso:** no plano gratuito, a cota estourada faz o Firestore recusar leituras até a virada do
dia, e a API inteira para de responder, não só o runner. Com `--poll-interval 30`, um runner ocioso cai para cerca de
8.640 leituras por dia.

**Como verificar:** no console do Firebase, aba Uso do Firestore, comparar as leituras de um dia com um runner ligado
e de um dia sem.

**Atualização (2026-11-29):** o cenário aconteceu. Com dois runners ligados desde a madrugada e o board aberto durante
as etapas, a cota acabou às 19:17 (horário de Brasília) e a API passou a responder 500 sem corpo. A spec
`firestore-read-budget` reduz o polling do runner e da tela; o item seguinte é o que ela deixa para fazer fora do código.
Com ela, a tabela acima deixa de valer: o runner faz poll a cada 30 s, recua para 120 s depois de 5 minutos sem
trabalho e lê dois documentos por poll, o que dá cerca de 1.500 leituras por dia para um runner ocioso. O
`--poll-interval 30` deixa de ser necessário.

**Atualização (2026-12-25):** o runner também move o relógio dos boards, e o poll ocioso passa a ler três documentos,
um deles depois da resposta. São 720 polls por dia, ou 2.160 leituras, quando nenhum board tem execução ativa. Com
execução ativa, um runner ocupado o dia inteiro num board só passa de 5.760 para cerca de 11.520 leituras, na conta
feita sobre o código.

### Índice de cards alterados (spec `firestore-read-budget`, 2026-11-29)

- [ ] Índice composto de `card` (`boardId` ASC, `updatedAt` ASC) publicado em produção

**O que fazer:** depois do merge, publicar os índices declarados no `firestore.indexes.json`:

```bash
npx -y firebase-tools@latest deploy --only firestore:indexes --project agent-board-prod-uluz
```

**Por quê:** a lista de cards passa a devolver só os cards alterados desde a última leitura da tela. Essa consulta
filtra por `boardId` e por intervalo de `updatedAt`, e o Firestore exige índice composto para isso.

**O que acontece sem isso:** a consulta falha, a API registra `card_changes_index_missing` no log e devolve a lista
completa, como antes. A tela funciona, mas cada mudança no board volta a custar uma leitura por card. A resposta
"sem mudança", que não lê nenhum card, continua funcionando sem o índice.

**Como verificar:** no console do Firebase, Firestore → Índices, o índice de `card` aparece como "Ativado". Nos logs
da API no Vercel, `card_changes_index_missing` deixa de aparecer depois de uma etapa rodar com o board aberto.

### Roteiro com o `claude` real antes de declarar o G2 (spec `local-runner`, 2026-11-26)

**O que fazer:** rodar uma etapa de verdade pelo runner, sem o agente de teste, num repositório descartável.

1. Criar um repositório de teste com o kit aplicado (`node kit/apply.mjs`) e ruleset protegendo `main`.
2. Importar o repositório num board com a API apontando para o GitHub real.
3. Na máquina do runner, `claude` logado e `git push` funcionando para esse repositório.
4. `pnpm --filter runner cli register <código> --api <API>` e `pnpm --filter runner cli start`, sem
   `--agent-command` e sem `--repo-base`.
5. Arrastar uma spec pequena para Análise e conferir o `plan.md` commitado na branch do card, o relatório no card e o
   custo impresso no terminal do runner.

**Por quê:** os testes e o modo de teste exercitam todo o caminho com um agente falso que não gasta nada. Ninguém
rodou ainda uma sessão real do `claude -p` pelo runner, e é ela que mostra se o `--max-turns`, o `--mcp-config` com o
token e o modo de permissão `acceptEdits` se comportam como o runner espera.

**O que acontece sem isso:** o G2 do roadmap fica sem evidência.

**Como verificar:** o card chega a Concluído e a branch tem um commit por etapa.

### Chave das credenciais da nuvem (spec `execution-credentials`, 2026-11-27)

**O que fazer:** gerar a chave e gravá-la no ambiente da API de produção, no gerenciador de segredos do provedor,
nunca em arquivo versionado.

```bash
openssl rand -base64 32
```

O valor vai em `CREDENTIALS_ENCRYPTION_KEY`. Guarde uma cópia fora do provedor (num cofre de senhas, por exemplo):
perder a chave equivale a apagar todas as tarefas agendadas cadastradas.

**Por quê:** a Fire URL e o token de cada tarefa agendada ficam cifrados no Firestore com AES-256-GCM. A chave fica no
ambiente da API, separada do banco, para que um vazamento do Firestore sozinho não entregue os tokens. Fora do
emulador não há chave padrão.

**O que acontece sem ela:** a API sobe e o build passa. O boot imprime
`[credentials] CREDENTIALS_ENCRYPTION_KEY is not set: saving scheduled tasks is switched off.` (ou a versão de erro,
quando o valor não decodifica para 32 bytes). Em "Minhas credenciais", a seção da nuvem mostra "O cadastro na nuvem
está desligado neste ambiente." com as ações desabilitadas, e `PUT /boards/<id>/credentials/scheduled-tasks/<etapa>`
responde `503 CREDENTIALS_ENCRYPTION_NOT_CONFIGURED`. Runners locais e disparos funcionam como antes. Sem a chave, o
executor da nuvem também fica desligado (ver a seção seguinte).

**Trocar a chave:** tudo o que foi cifrado com a anterior deixa de abrir. O prefixo `v1` do valor guardado reserva
espaço para rotação com duas chaves, que ainda não existe; até lá, trocar a chave significa pedir a cada membro que
cadastre as tarefas de novo.

**Como verificar:** com a API publicada, `GET /boards/<id>/credentials` devolve `"cloudCredentialsEnabled": true`, e
cadastrar uma tarefa na tela muda a linha da etapa para "Cadastrada", com os quatro últimos caracteres do id e do
token. Na resposta do `PUT` e no documento `credential/<boardId>__<userId>__<etapa>` do Firestore, nem a URL nem o token
aparecem em claro.

### Push no celular (spec `web-push-notifications`, 2026-12-02)

**O que fazer:** gerar a chave VAPID uma vez e gravá-la no ambiente da API, no gerenciador de segredos do provedor.
Não precisa de dependência:

```bash
node -e "console.log(require('node:crypto').generateKeyPairSync('ec',{namedCurve:'prime256v1'}).privateKey.export({format:'jwk'}).d)"
```

- [ ] `WEB_PUSH_VAPID_PRIVATE_KEY` na Vercel da API (produção e, se o preview for usar push, preview).
- [ ] `WEB_PUSH_SUBJECT` com uma URL `https:` do painel ou um `mailto:` de contato, se `NEXT_PUBLIC_APP_URL` não for
      `https:`. A Apple exige um dos dois no `sub` do token.
- [ ] Verificação no aparelho, com Android no Chrome e iPhone com o board na Tela de Início (iOS 16.4 ou mais novo):
      ativar na conta (Notificações), fechar o navegador, fazer um agente chamar `ask` e conferir que o push chega e
      que o toque abre o card na pergunta. Depois remover o dispositivo na conta e conferir que o próximo push não
      chega.
- [ ] No iPhone, confirmar que o login com GitHub funciona dentro do app da Tela de Início (o login abre um popup).
      Se o popup não voltar ao app, abrir uma spec para login por redirecionamento no modo standalone.

**Por quê:** a API assina cada push com a chave privada (VAPID) e cifra o corpo com as chaves do navegador; a chave
pública sai da privada e chega ao app pelo `GET /push-subscriptions`. Só um aparelho com serviço de push real prova
que ele aceita o que a API manda.

**O que acontece sem ela:** a API sobe e o build passa. O boot imprime
`[push] WEB_PUSH_VAPID_PRIVATE_KEY is not set: push to devices is switched off.` (ou a versão de erro, quando o valor
não é uma chave P-256 de 32 bytes em base64url). A aba Notificações da conta fica sem a coluna de push, sem o
horário de silêncio e sem a seção de dispositivos, e `POST /push-subscriptions` responde `503 WEB_PUSH_NOT_CONFIGURED`.
O sino e o aviso do navegador com a aba aberta seguem iguais. No emulador do Firestore vale uma chave de
desenvolvimento pública.

**Trocar a chave:** toda inscrição feita com a chave antiga deixa de valer e é apagada no envio seguinte. Cada pessoa
ativa de novo em cada dispositivo.

**Como verificar:** com a API publicada, `GET /push-subscriptions` devolve `publicKey` com 87 caracteres, e a seção
"Celular e aba fechada" aparece na conta.

### Aceitar a recomendação pela notificação (spec `ask-reply-from-notification`, 2026-12-16)

**O que fazer:**

- [ ] Publicar a política de TTL de `pushReplyToken.expiresAt`: `firebase deploy --only firestore:indexes`. Sem ela os
      documentos vencidos ficam na coleção; a rota continua recusando o token pelo `expiresAt`.
- [ ] Confirmar que `NEXT_PUBLIC_API_URL` está definida no app em produção: o botão chama `/api/push-replies` no app, e
      o app repassa à API por essa variável. Sem ela o botão responde `PUSH_REPLY_UNAVAILABLE` e o card abre.
- [ ] Verificação em aparelho real: Android no Chrome e iPhone com o board na Tela de Início. Fazer um agente chamar
      `ask` com uma pergunta e `recommended`, tocar "Aceitar recomendação" e conferir a notificação "Resposta enviada" e
      a resposta no card com o seu login. Repetir no Firefox, que só deixa abrir janela logo depois do clique.

**Por quê:** o botão de ação da notificação depende do navegador e do sistema: o Chrome no Android mostra até dois, e o
macOS só mostra botões em alertas expandidos. Só um aparelho real prova o que cada um desenha.

**O que acontece sem ela:** a notificação continua com o texto de hoje quando o navegador ignora botões, e o toque abre
o card.

**Como verificar:** depois do deploy, `POST /push-replies` com um token inventado devolve
`401 PUSH_REPLY_TOKEN_INVALID`, e o Firestore passa a listar a política de TTL em `pushReplyToken`.

**Reverter:** reverter os commits da feature. A coleção `pushSubscription` fica sem leitor; apagá-la é um script
avulso.

---

### API pública para a nuvem (spec `cloud-routines-runner`)

**O que fazer:** publicar a API em HTTPS e gravar a origem pública em `API_PUBLIC_URL` (`https://api.exemplo.dev`,
sem caminho), junto com `CREDENTIALS_ENCRYPTION_KEY`. Cada membro cria a tarefa agendada pelo guia "Como criar a
tarefa agendada" em Minhas credenciais e libera o domínio da API no acesso de rede do ambiente da nuvem.

**Por quê:** a sessão na nuvem chama as ferramentas do board por HTTP, com o token do `run` que vai no texto de
disparo. Sem uma URL que ela alcance, a etapa termina por tempo limite.

**O que acontece sem isso:** a API sobe e o build passa. A nuvem nunca é escolhida: a etapa que só aceita nuvem
termina com `no_credential`, e as demais esperam o runner local, como antes.

**Como verificar:** com um runner offline, uma tarefa cadastrada na etapa e o card disparado, o `run` ganha
`executor: "cloud"` e `sessionUrl` (`https://claude.ai/code/...`), o card mostra "rodando" e a etapa fecha com
commit e push na branch do card. Pendente de execução real: depende de API pública, conta claude.ai e tarefa
criada pelo guia; os testes automáticos cobrem o adapter com `fetch` simulado.

### Expiração das entregas do webhook do GitHub (spec `webhook-delivery-dedup`, 2026-12-02)

- [ ] Política de TTL em `webhookDelivery.expiresAt` ativa em produção

**O que fazer:** depois do merge, publicar o `firestore.indexes.json`, que agora declara a política de TTL da coleção
`webhookDelivery` em `fieldOverrides`:

```bash
npx -y firebase-tools@latest deploy --only firestore:indexes --project agent-board-prod-uluz
```

**Por quê:** a rota `POST /github/webhook` grava o `X-GitHub-Delivery` de cada evento de PR que mudou um card, com
`expiresAt` sete dias à frente, para não processar duas vezes a mesma entrega. Quem apaga o documento vencido é a
política de TTL do Firestore; o código não apaga nada.

**O que acontece sem isso:** a deduplicação funciona igual, porque só depende de o documento existir. Os documentos
não expiram e a coleção cresce um documento por entrega de PR com efeito, algumas dezenas por dia no uso pessoal.
Nenhuma leitura fica mais cara, porque a consulta é por id.

**Como verificar:** no console do Firebase, Firestore → Time-to-live, a política em `webhookDelivery` / `expiresAt`
aparece como ativa (o Firestore leva um tempo para criá-la). Uma semana depois da primeira entrega de PR em produção,
a coleção não deve ter documento com `expiresAt` mais de um dia no passado: o Firestore costuma apagar o documento
vencido em até 24 horas, sem garantia de prazo.

---

### Sandbox das sessões do runner (spec `runner-sandbox`, 2026-12-03)

- [ ] API em produção antes de qualquer runner atualizado
- [ ] `bubblewrap` e `socat` nas máquinas Linux com runner de board com sandbox
- [ ] Claude Code 2.1.285 ou mais novo nas máquinas com runner de board com sandbox
- [ ] Uma etapa de `/develop` real com `sandbox.enabled: true` terminando com sucesso

**O que fazer:** publicar a API primeiro e só depois rodar `pnpm --filter runner install-bin` em cada máquina. Em
toda máquina Linux que vá rodar etapas de um board com sandbox, `apt-get install bubblewrap socat` (no macOS não
precisa de nada). Depois ligar `sandbox.enabled: true` no `.kanban/board.yml` do board, recarregar a configuração e
rodar uma etapa de `/develop` comum.

**Por quê:** a API antiga recusa com 400 o `runnerExit` e o `exit` `sandbox_unavailable`, e o card ficaria
"rodando" até o prazo. Sem `bwrap` e `socat`, o runner recusa a etapa de um board com sandbox. A etapa real mede o
que os testes não medem: `git commit` e `git push` dentro do sandbox, o `gh` como helper de credencial, o
`agent-board-upload` e o `pnpm` da sessão.

**O que acontece sem isso:** boards sem o bloco `sandbox` funcionam como antes. Num board com sandbox, a máquina sem
o pré-requisito fecha a etapa com o motivo "Esta máquina não roda o sandbox que o board pede", sem nova tentativa.
Num Claude Code anterior à 2.1.285, o `.claude/settings.json` do repositório ainda consegue afrouxar o sandbox
(`excludedCommands`, `allowWrite`, `allowedDomains`), e o runner não confere a versão.

**Como verificar:** a linha do tempo do card mostra "Sessão com sandbox." e a etapa fecha com `success`. Se o
`git push` falhar com erro de credencial, a correção prevista é `excludedCommands: ["git push *"]` no bloco que o
runner escreve.

### Varredura de segredo do runner (spec `runner-secret-scan`, 2026-12-04)

- [ ] Gitleaks no `PATH` de cada máquina que roda o runner
- [ ] Uma etapa real que tente commitar um segredo de teste, recusada com arquivo e linha no card

**O que fazer:** instalar o Gitleaks em cada máquina com runner (`brew install gitleaks` no macOS; no Linux, o
binário do release com o SHA-256 conferido, como no job `secrets` do CI) e rodar `pnpm --filter runner
install-bin` para levar o hook novo. Depois pedir a um agente, numa etapa de teste, que grave uma chave montada em
tempo de execução num arquivo e commite.

**Por quê:** o runner não instala o Gitleaks. Sem ele, a etapa segue sem varredura e só a nota de início do card
avisa. O teste real mede o que a suíte não mede: o binário de verdade dentro do hook do Claude Code.

**O que acontece sem isso:** a etapa roda como antes, sem a barreira contra segredo no commit; o job `secrets` do CI
continua valendo para este repositório, não para os importados.

**Como verificar:** a linha do tempo do card traz "O runner recusou um commit: possível segredo em `arquivo:linha`"
e o histórico final da branch não tem o valor.

---

### Correção automática de CI com commit status (spec `runner-corrigindo-pipiline-hoje-ja`, 2026-12-04)

- [ ] GitHub App do board com a permissão `Commit statuses: Read-only` e o evento `Status` assinado
- [ ] `gh auth status` ok nas máquinas dos runners, com leitura ao Actions do repositório dos cards
- [ ] Uma PR com lint quebrado recebe o commit de correção do `/fix-checks`
- [ ] Uma PR com o deploy da Vercel limitado fica em "esperando você" sem gastar tentativa

**O que fazer:** no painel do App (Settings, Developer settings, GitHub Apps), em Permissions, dar `Commit
statuses: Read-only` em Repository permissions e marcar `Status` em Subscribe to events; cada instalação aceita a
permissão nova. Em cada máquina de runner, `gh auth status`. Depois, abrir uma PR de teste com um `pnpm check`
quebrado e outra com um check que falha por motivo de ambiente.

**Por quê:** o board não via o deploy da Vercel, que publica commit status e não check suite. Sem a permissão, a
leitura de status responde 403 e o board segue só com as suítes, como antes; sem o evento, a releitura de 60
segundos cobre o webhook. O `gh run view` e o `gh pr checks` só funcionam com o `gh` autenticado na máquina.

**O que acontece sem isso:** o board continua vendo só as suítes. Uma falha de deploy não dispara o
`/fix-checks` e não aparece nos checks do card. Em runner com `sandbox.enabled`, confira também se
`api.github.com` está liberado para o `gh`.

**Como verificar:** a linha do tempo mostra "Checks da PR #N falharam" seguido do commit de correção, ou "Nenhuma
falha dos checks da PR #N se corrige com código" com o motivo e o que fazer de cada check.

### Índices da página Números (spec `flow-metrics`, 2026-12-07)

- [ ] Os três índices compostos novos estão publicados: `run (boardId, finishedAt desc)`, `cardEvent (boardId, type, createdAt desc)` e `card (boardId, lane, movedAt desc)`
- [ ] A página Números de um board abre sem erro e o log da API não tem `index-missing`
- [ ] A rota `GET /boards/:id/stage-estimates` (duração típica no diálogo de disparo e previsão do ciclo) usa o mesmo índice `run (boardId, finishedAt desc)`; sem ele responde 503 `STAGE_ESTIMATES_INDEX_MISSING` e a tela só esconde a faixa e a previsão. Sem índice novo e sem env

**O que fazer:** `npx -y firebase-tools@latest deploy --only firestore:indexes`. Esperar os índices saírem de
"Criando" em Firestore, Índices.

**Por quê:** a página lê `run`, `cardEvent` e `card` com igualdade, intervalo e ordenação no mesmo campo, e o
Firestore exige índice composto para isso. O emulador não exige, então nenhum teste local acusa a falta.

**O que acontece sem isso:** `GET /boards/:id/metrics` responde 503 `FLOW_METRICS_INDEX_MISSING` e a página mostra
"Os números estão indisponíveis no momento". O resto do board segue igual.

**Como verificar:** abrir Números em um board com histórico e conferir que os números aparecem; procurar
`[flow-metrics] index-missing` no log da API. Cada abertura sem cache lê cerca de 600 documentos no volume de
referência (40 features por mês) e até 2.550 no teto; se `truncated` aparecer com frequência ou a aba de uso
passar de 40 mil leituras num dia, reavaliar um agregado gravado.

### Webhook do Discord do board (spec `chat-webhook-notifications`, 2026-12-23)

**O que fazer:** no ambiente da API de produção, conferir `CREDENTIALS_ENCRYPTION_KEY` (a mesma das credenciais da
nuvem) e `NEXT_PUBLIC_APP_URL`. Publicar o TTL com `npx -y firebase-tools@latest deploy --only firestore:indexes`.
Depois, cadastrar um webhook de um canal de teste e conferir no Discord real: a mensagem chega com negrito e link;
um card com `@everyone` no título não notifica ninguém; um webhook apagado mostra o código HTTP na tela.

**Por quê:** a URL fica cifrada com a chave das credenciais e o link da mensagem sai do endereço do app. O formato da
URL, o limite de 2000 caracteres, `allowed_mentions` e `?wait=true` não foram conferidos contra o Discord: os testes
usam um `fetch` falso.

**O que acontece sem isso:** sem a chave, a seção Discord aparece desligada e nada é enviado. Trocar a chave obriga a
colar a URL de novo. Sem `NEXT_PUBLIC_APP_URL`, a mensagem sai sem link. Sem o TTL, os registros de envio ficam no
banco.

**Como verificar:** em Configuração, Discord, "Enviar teste" mostra que o Discord aceitou e a mensagem aparece no
canal com o link do board.

---

### Permissões do revert de entrega (spec `delivery-revert`, 2026-12-24)

- [ ] Num repositório de teste com o App instalado, "Reverter entrega" abre a PR só com Contents e Pull requests em escrita
- [ ] Anotado o que o GitHub responde num revert com conflito e num revert de PR que mexeu em `.github/workflows/`
- [ ] Conferido que a branch criada se chama `revert-<número>-<branch>` e que o CI do repositório roda na PR

**Por quê:** a mutation `revertPullRequest` só foi exercitada contra o GitHub falso. O board usa o nome da branch
para recuperar uma PR criada e não gravada no card.

**O que acontece sem isso:** se o contrato ou a permissão forem outros, o card mostra o erro com o link da PR
original e a pessoa reverte pelo GitHub.

---

## Ordem na primeira ida a produção

Projeto Firebase → service account → build passa → `CORS_ORIGIN` → deploy da API → publicar rules e
índices → login GitHub no domínio → GitHub App (o webhook precisa da API no ar) → branch protection →
storage, se for usar.

Referências: [`SETUP.md`](SETUP.md) (variáveis) · [`SECURITY.md`](SECURITY.md) (postura e comandos) ·
[`ARCHITECTURE.md`](ARCHITECTURE.md).
