# Critérios de Aceite (Checklist)

Legenda: ✅ verificado, ❌ falhou, 🔒 não verificado nesta etapa (o motivo está no texto). Todo ✅ abaixo vem
de teste automatizado rodado nesta etapa; nenhum vem de afirmação herdada.

- [x] ✅ **Suíte de GitHub App com link para o run da cabeça**
  Numa PR cuja suíte terminou em falha, o nome da suíte no painel abre a página do check run que falhou. Sem
  falha, abre o primeiro run por `id`, e uma suíte com vários runs mostra um link só. Meio: unit
  (`pullRequestHeadChecks`, `githubRestClient`). No painel real: 🔒 (ver "Verificação visual" no report).

- [x] ✅ **Commit status com link para o `target_url`**
  Status com `target_url` `https` mostra o nome como link, vindo do webhook `status` ou da sincronização, e o
  título do link mostra o domínio. Meio: unit (`pullRequestWebhook`, `githubRestClient`, contrato
  `commitStatusCheck`, `cardPullRequest`). Com repositório real: 🔒.

- [x] ✅ **Check sem link conhecido aparece como antes**
  Status sem `target_url`, suíte sem run e check gravado antes da feature (campo `url` ausente) aparecem só
  com o nome, sem `<a>` e sem ícone. O card antigo ganha o link na sincronização seguinte, sem migração.
  Meio: unit (`cardPullRequest`, `cardMapper`, `pullRequestHeadChecks`). O "Verificar agora" num card
  gravado no emulador: 🔒.

- [x] ✅ **Só `https`, em nova aba**
  `http:`, `javascript:`, `data:`, endereço relativo e URL com usuário e senha nunca viram `href`, na entrada,
  na leitura do documento e na renderização. Todo link leva `target="_blank"` e `rel="noreferrer noopener"`.
  Meio: unit (`pullRequest.test` do contrato, `cardMapper`, `cardPullRequest`).

- [ ] 🔒 **Acessibilidade do link**
  `aria-label`, `title` com o domínio e ícone `aria-hidden` estão cobertos em jsdom (`cardPullRequest`). Anel
  de foco visível, truncamento do nome longo com o ícone à vista e contraste em light, dark e 390 px exigem a
  tela renderizada e não foram medidos: o emulador não importa board sem login do GitHub.

- [x] ✅ **Relatório do `/fix-checks` com o mesmo link**
  O update na linha do tempo mostra cada check que casa por `name` ou `app` como link e deixa em negrito o que
  não casa; colchetes no nome são escapados. Meio: unit (`orchestratorPullRequest`) e o teste novo
  `specMarkdown` (`**[lint \[node 22\]](<https://...>)**` vira um `<a>` com texto `lint [node 22]`, nova aba e
  `noopener`). Ressalva: sem a frase do Passo 5 nos dois `fix-checks.md`, o link só aparece quando o agente
  repete o nome exato. A frase segue pendente (escrita recusada).

- [x] ✅ **Custo de chamadas ao GitHub**
  Com suítes iguais às gravadas e link resolvido, a sincronização não chama `check-runs`. Suíte que muda,
  cabeça nova ou suíte nova geram uma chamada para todas. Meio: unit (`pullRequestHeadChecks`) e
  `cardReadBudget` sem asserção afrouxada.

- [x] ✅ **Falha ao ler check runs não derruba a PR**
  Erro do GitHub em `listCheckRuns` deixa as suítes com nome e conclusão e sem link, sem `error.code` novo; a
  próxima sincronização tenta de novo. Meio: unit (`pullRequestHeadChecks`). Nenhum `error.code` novo:
  `apiErrorCodesTranslated` passou na suíte da API.

- [x] ✅ **Antes × depois**
  Resumo de checks, regra de merge, decisão do `/fix-checks` automático e contagem continuam iguais; só os
  links mudam. Meio: suítes inteiras verdes (api 2455, app 1871, contrato 805), incluindo os testes de
  checks já existentes.

- [ ] 🔒 **Link ausente entre o webhook `check_suite_completed` e a próxima sincronização**
  O webhook grava a suíte sem `url`; a sincronização seguinte lê `check-runs` e grava o link. O contrato
  cobre a gravação sem `url` e `pullRequestHeadChecks` cobre a resolução na sincronização. O percurso no
  emulador (antes e depois do intervalo) não foi feito.
