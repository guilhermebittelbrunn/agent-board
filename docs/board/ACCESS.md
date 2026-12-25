# Acesso e colaboração

O GitHub é a fonte de identidade e de permissão: todos entram com a conta do GitHub, e o papel no board nunca passa do que a pessoa pode fazer no repositório.

## Identidade

- **Login:** Firebase Auth com o provedor GitHub (`GithubAuthProvider`). O `@repo/auth` herdado já é Firebase; no board fica só o GitHub (spec `github-sign-in`), com e-mail/senha restrito ao emulador.
- **Perfil:** campo `github` no documento `user`, no formato `GithubIdentity` de `@repo/kanban-contract`: `id` (estável, é a chave), `login` (pode mudar, reescrito a cada login), `name` e `avatarUrl`. Sem cadastro por e-mail.

## GitHub App do board

Um GitHub App próprio, separado do Claude GitHub App (que as sessões do Claude Code usam para clonar e abrir PR). Instalado na conta ou organização dona dos repositórios.

| Permissão do App | Para quê |
|------------------|----------|
| Metadata: read | Consultar a permissão de cada membro no repositório |
| Contents: read & write | Ler `.kanban/board.yml`, `specs/` e `docs/features/`; atualizar a branch da PR com a base (`PUT /repos/{o}/{r}/pulls/{n}/update-branch`) e fazer o merge (`PUT /repos/{o}/{r}/pulls/{n}/merge`), inclusive o da PR de revert; criar a PR de revert (mutation GraphQL `revertPullRequest`) |
| Pull requests: read & write | Abrir a PR do card na coluna Aguardando PR (`POST /repos/{o}/{r}/pulls`), ler a PR por número ou por branch, tirar o rascunho (mutation GraphQL `markPullRequestReadyForReview`) e conferir se está atrás da base; abrir o revert de uma entrega (`revertPullRequest`) |
| Issues: read | Comentários gerais da PR |
| Checks: read | Estado do CI da PR (suítes dos GitHub Apps) |
| Commit statuses: read | Estado do CI que não é suíte, como o deploy da Vercel (`GET /repos/{o}/{r}/commits/{sha}/status`). Sem ela o GitHub responde 403 e o board segue só com as suítes |
| Deployments: read | Link e estado do deploy de preview da PR (evento `deployment_status`). Sem ela o evento não chega e o card não mostra preview |
| Webhooks | `pull_request`, `pull_request_review`, `issue_comment`, `check_suite`, `status` e `deployment_status` (estado da PR do card) e `installation_repositories` (chega sem assinar). `member` e `pull_request_review_comment` ficam de fora: o primeiro exige Administration, e o segundo repetiria cada comentário que já chega dentro do `pull_request_review` |

Sem `Pull requests: write` no repositório, o GitHub responde 403 ao criar a PR. O board grava
`GITHUB_APP_PERMISSION_MISSING` no card, que mostra o erro e o botão "Tentar de novo"
(`POST /boards/:id/cards/:slug/pull-request`, papel `operator` ou acima); nada responde 500.

Contents: write é a permissão mais larga que o App passa a ter: com ela o token de instalação consegue
escrever em qualquer branch não protegida do repositório, não só atualizar a da PR. O board só chama
`update-branch` e `merge`, sempre com a cabeça esperada (`expected_head_sha` e `sha`), mas a permissão é do
App inteiro. Duas mitigações: instalar o App repositório a repositório, e proteger a branch base (revisão
obrigatória ou checks exigidos), que o GitHub aplica também ao merge feito pelo App. Sem Contents: write, o
merge e a atualização respondem `GITHUB_APP_PERMISSION_MISSING` e o resto do board segue funcionando.

As ações da PR (marcar pronta, atualizar com a base, resolver conflitos e fazer merge) exigem o papel
`operator` ou acima, conferido na API em cada rota; "Sincronizar agora" vale para qualquer membro. O merge sai
no GitHub como `<app>[bot]`; a linha do tempo do card diz quem clicou.

"Reverter entrega" e o merge da PR de revert exigem o mesmo papel; sincronizar o revert vale para qualquer
membro. O App não pede a permissão Workflows. Ainda não foi conferido com um repositório real se Contents e
Pull requests em escrita bastam para `revertPullRequest`, nem o que acontece com uma PR que mexeu em
`.github/workflows/`; uma recusa do GitHub aparece no card com o motivo e o link da PR original.

Preparar um repositório sem pipeline pelo wizard exige `maintain` nele (conferido a cada chamada, e de novo a cada passo do preparo); criar o board continua exigindo `admin`. A escrita usa o token de instalação (Contents e Pull requests: write). A adaptação roda no runner local de quem abriu o preparo, com a assinatura do Claude dessa pessoa; o run não tem board nem card, e o token dele só aceita `complete_stage` e `post_update` do próprio preparo.

A permissão de um membro vem de `GET /repos/{owner}/{repo}/collaborators/{username}/permission` com o token de instalação. O campo `role_name` (`read`, `triage`, `write`, `maintain`, `admin`) é o `GithubRepoRole` do `@repo/kanban-contract`; usuário sem acesso vira `none`.

## Papéis no board

| Papel | O que pode fazer | Exige no GitHub |
|-------|------------------|-----------------|
| `owner` | Tudo, mais configurar colunas, a API key e o webhook do Discord do board, e excluir o board | `admin` |
| `maintainer` | Convidar e remover membros, editar colunas e a agenda de ciclos, ver a Atividade do board | `maintain` |
| `operator` | Escrever, descobrir e aprovar specs, priorizar e arrastar cards (dispara a etapa), rodar ciclos, marcar um card para começar quando as dependências forem entregues, responder perguntas, enviar comentário à sessão que roda, pausar e retomar os disparos do board; anexar imagem em comentário e no pedido de refazer a etapa | `write` |
| `viewer` | Ver board, cards, ciclos e relatórios; comentar só com texto | `read` |

**Papel efetivo = o maior papel que não passa do papel no board nem da permissão no GitHub** (`resolveEffectiveRole`). Exemplos: `operator` com `read` no GitHub vira `viewer`; `owner` com `write` vira `operator`; quem perdeu o repositório perde o board.

Publicar um comentário é de qualquer papel. Enviá-lo à sessão que está rodando muda o que o agente faz, então exige o mesmo que disparar uma etapa: `operator` para cima.

Quando checar:

- no login e ao abrir um board (com cache curto);
- **sempre** antes de disparar uma etapa;
- quando chega um webhook `member` ou `installation_repositories` daquele repositório (invalida o cache).

## Convites

- Por login do GitHub. O convite fica `pending` até a pessoa entrar pela primeira vez; ao entrar, vira `active` com o papel efetivo calculado.
- Só `maintainer` e `owner` convidam; ninguém convida para um papel acima do próprio.
- Remover um membro não apaga o que ele fez: `runs` e `events` guardam o autor.

## Com que credencial a execução roda

Ordem de escolha da credencial quando alguém dispara uma etapa:

1. A credencial **de quem disparou** que sirva ao executor da etapa: o runner local que ele registrou, ou as tarefas agendadas da conta dele (uma por etapa, com a URL de disparo).
2. Se ele não tiver, a **API key do board**, se o `owner` configurou.
3. Se nada servir, o disparo é recusado e o motivo aparece no card.

Quem dispara pode também escolher o executor: Automático, Runner local ou Nuvem (`requestedExecutor` na
execução, separado de `executor`, que diz onde ela rodou). O seletor só aparece quando a pessoa tem os dois
caminhos. Escolha explícita nunca cai no outro executor: se o escolhido não serve, o disparo é recusado com
`RUN_EXECUTOR_CHOICE_UNAVAILABLE` (409), e uma escolha que perde o executor depois de enfileirada termina em
`no_runner` (local) ou `no_credential` (nuvem). A API key do board só entra no Automático.

Quem dispara escolhe também o modelo e o esforço daquela execução (`model` e `effort` no corpo do disparo, valores do
`board.yml`); a escolha vale só para a run e exige o mesmo papel do disparo.

Os commits saem no nome de quem executou cada etapa. A PR é aberta pelo board com o token de instalação,
então o autor dela no GitHub é o bot do App (`<app>[bot]`). O `/mediate` disparado por comentário roda no
executor de quem disparou a etapa de PR. `viewer` nunca dispara. Toda execução grava em `runs` quem disparou, com qual credencial e o modelo.

Regra da Anthropic que isso respeita: o login de uma assinatura do Claude é para uso próprio. O board nunca usa a assinatura de uma pessoa para rodar o que outra disparou; quando a credencial não é de quem disparou, é uma API key.

## Fases

- **MVP:** login GitHub, membros e papel `viewer` (alguém acompanha o board com você).
- **Fase 2:** convites para `operator` e disparo com a credencial de cada membro.
- **Fase 4:** API key do board como fallback.
