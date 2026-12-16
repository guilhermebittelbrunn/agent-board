# Revisão: link de cada check da PR

Escopo: `git diff origin/main...HEAD` na branch `feat/pr-check-links` (5 commits do `/develop`), com o
`develop/handoff.md` como referência. A revisão foi feita por leitura e pelos gates estáticos; ninguém subiu o
app nem rodou a suíte aqui.

## Branch

- Nome: `feat/pr-check-links`, reutilizada. Veio do board (`branchPattern`) e tem `main` como base.
- Regex do padrão de `.claude/rules/git-commits.md`: passou (`branch OK: feat/pr-check-links`). A forma sem
  `project` vale porque a feature toca mais de um app.
- No modo board quem nomeia a branch é o board, então ela não foi renomeada nem recriada.

## Achados

| Severidade | Onde | Problema | Ação |
|---|---|---|---|
| 🟡 | `.claude/commands/fix-checks.md:86`, `kit/.claude/commands/fix-checks.md:86` | Falta a frase que manda o agente pôr em `check` o `name` do item de `failedChecks`, como veio. Sem ela, `findCheckLink` só acha o link quando o agente repete o nome exato (ou o `app`), e o resto do relatório sai em negrito sem link. | Edição recusada de novo pela permissão de arquivo sensível, nos dois arquivos. Fica como pendência; não contornei. |
| 🟡 | `packages/kanban-contract/src/pullRequest.ts:314` | O webhook `check_suite_completed` grava a suíte sem `url`. Entre o webhook e a próxima sincronização, o painel mostra o nome sem link. A sincronização seguinte vê o `url` ausente, lê `check-runs` e grava o link. | Aceito como está: é o desenho do plano (link resolvido só na sincronização) e o estado intermediário é o de "sem link", que a spec admite. Vai para a lista do `/test`. |
| 🟢 | `apps/api/(shared)/lib/github/github-rest-client.ts:690` | `listCheckRuns` lê só a primeira página (`per_page=100`). Numa cabeça com mais de 100 runs, a suíte pode ficar com o link do primeiro run em vez do que falhou, ou com `null`. | Sem ação; já estava nas lacunas do handoff. |
| 🟢 | `apps/api/(shared)/lib/pull-request/pull-request-events.ts:7` | `escapeLinkText` escapa `\`, `[` e `]`, mas não `*` nem `` ` ``. Um nome de check com `**` quebra o negrito do item. O texto sem link já tinha esse comportamento antes da feature. | Sem ação. |
| ✅ | `packages/kanban-contract/src/pullRequest.ts:164` | `checkLinkOf` aceita só `https:`, recusa usuário e senha na URL e corta acima de 2048 caracteres. Devolve `url.href`, que já vem com `<`, `>` e espaço codificados, então o link não escapa do `<...>` no markdown. | |
| ✅ | Validação nas entradas | `target_url` do status (REST e webhook) passa por `commitStatusCheck`; `html_url` do run passa por `suiteRunLink`; o mapper relê o Firestore com `storedCheckLink` (`card.mapper.ts:424`); a tela revalida com `checkLinkHost`. | |
| ✅ | `CardPullRequest.tsx:104` | `CheckName` usa `<a>` com `target="_blank"` e `rel="noreferrer noopener"`, `aria-label` do dicionário (`cardDetail.pullRequest.checks.open`) com o nome visível dentro, ícone com `aria-hidden`, anel em `focus-visible` no lugar do `outline`, e `min-w-0` + `truncate` para nome longo. O estilo segue o link do título da PR na linha 199. | |
| ✅ | `pull-request-head-checks.ts:52` | `check-runs` só é lido quando as suítes mudaram ou o link ainda não foi resolvido. Com as suítes iguais às gravadas e link resolvido, não há chamada a mais por sincronização. O teste `pullRequestHeadChecks` cobre os dois caminhos. | |
| ✅ | Contrato | `PullRequestCheck.url`, `checkLinkOf`, `checkLinkHost` e `findCheckLink` vivem em `@repo/kanban-contract`, e API e app importam de lá. O SDK não mudou: `CardPullRequestDTO` herda o campo. | |

## Segurança (`security-audit`, modo guidance)

Superfície: URL externa escrita por terceiros (`target_url` vem de qualquer integração com acesso de escrita
ao repositório) e guardada no card, renderizada como link no painel e no markdown da timeline.

Não encontrei achado confirmado:

- `javascript:`, `data:`, `http:` e URL relativa são recusados no contrato, e a tela revalida antes de
  montar o `href`.
- O servidor nunca faz requisição para a URL guardada. A única chamada nova vai para a API do GitHub, com
  origem fixa e `sha` passado por `encodeURIComponent`.
- O link abre com `noopener noreferrer`, então a página de destino não recebe `window.opener` nem o endereço
  do card.
- O destino aparece no `title` e no `aria-label` pelo `host`, que o `URL` devolve em punycode para domínio
  internacionalizado.
- No relatório do `/fix-checks`, a URL vem dos checks já validados do card, não do texto do agente. O agente
  só fornece o nome, que entra escapado no texto do link.

Quem publica um status com `target_url` para um site qualquer consegue que o board mostre esse link. O GitHub
faz o mesmo na tela dele; é o risco que a spec registrou e mitigou mostrando o domínio.

## UI (`web-design-guidelines`, `review-animations`)

Por leitura, `CheckName` passa nos itens de link, foco, ícone decorativo, estado de hover e truncamento. O
diff não tem animação nem transição, então a `review-animations` não se aplica. Contraste do ícone e o
truncamento em 390 px só dá para medir com a tela de pé (lista abaixo).

## Correções aplicadas

Nenhuma no código. A única correção clara era a frase dos dois `fix-checks.md`, e a permissão recusou a
escrita nos dois.

## Raio de impacto

- `@repo/kanban-contract`: o evento `commit_status` passou a exigir `url`, e `GithubClient` ganhou
  `listCheckRuns`. Quem monta um desses à mão precisa do campo novo. O typecheck de `api`, `app` e `runner`
  passou, então nenhum consumidor ficou para trás.
- `apps/api`: `listHeadChecks` recebe os checks gravados (`stored`, padrão `[]`). Chamadores:
  `pull-request-sync.ts:79` e `pull-request-checks.ts:42`. O segundo persiste os checks lidos no `claim`,
  então o link também sobrevive nesse caminho.
- `apps/app`: só `CardPullRequest.tsx`. O markdown da timeline (`SpecMarkdown`) já aceitava link `https` e
  trata o token de escape do `marked`.

## Verificar no `/test`

1. Link do "Fake CI" no painel (o handoff afirma, só o jsdom mediu). Repro: emulador + `pnpm seed`, abrir um
   card com PR na branch fake de checks falhando, conferir no DOM `href` `https://github.com/...`,
   `target="_blank"`, `rel` com `noopener`, `title="github.com"` e o `aria-label` "Abrir o check Fake CI em
   github.com".
2. Card gravado antes da feature ganha o link. Repro: card com `checks` no Firestore sem o campo `url`; abrir
   o card ou clicar em "Verificar agora" e confirmar que o link aparece e que houve uma escrita só.
3. Link some entre o webhook `check_suite_completed` e a próxima sincronização. Repro: disparar o webhook de
   suíte no emulador e abrir o card antes e depois do intervalo de sincronização. Esperado: sem link, depois
   com link, sem link quebrado no meio.
4. Light, dark e 390 px: nome longo truncado com o ícone visível, anel de foco ao navegar por teclado,
   contraste do ícone `text-muted-foreground`.
5. Relatório de checks não corrigíveis na timeline: o item com link abre em nova aba e um nome com `[` ou `]`
   aparece sem a barra de escape. O Vitest (`orchestratorPullRequest`) cobre só o texto gerado, não a
   renderização.

## Lacunas de teste

- `listCheckRuns` com mais de 100 runs: continua aberta (handoff).
- Teste isolado do `listCheckRuns` do fake: continua aberta (handoff). Cobertura indireta via
  `cardReadBudget`.
- Renderização no `SpecMarkdown` de `[nome\[1\]](<https://...>)` dentro de negrito: nova, aberta. Um teste de
  componente com esse markdown fecha o item 5 da lista acima sem browser.

## Decisões tomadas sem pergunta

- A frase do `/fix-checks` fica como pendência em vez de contornar a permissão. Regra: `least_impact`. Não é
  decisão de produto.
- O link ausente entre o webhook de suíte e a próxima sincronização fica como está. Regra: `spec` (a spec
  propõe ler o link só quando a suíte muda e admite check sem link). Não é decisão de produto.
- Paginação de `check-runs` fica fora. Regra: `least_impact`. Não é decisão de produto.

## Gates

- `pnpm turbo run typecheck` em `api`, `app`, `runner`, `@repo/kanban-contract` e
  `@repo/internationalization`: 5 de 5 sem erro (cache).
- `pnpm check`: 1548 arquivos, sem erro.
- Cobertura do `apiErrors`: nenhum `error.code` novo. Não rodei de novo; o handoff mediu
  `apiErrorCodesTranslated` passando na suíte da `api`.

## Pendências

- Aplicar nos dois `fix-checks.md` (linha 86) o texto: "Cada item leva o nome do check (em `check`, o `name`
  do item de `failedChecks`, como veio), o motivo e o que a pessoa precisa fazer." A escrita precisa de
  permissão para `.claude/commands/` e `kit/.claude/commands/`.

## Plano de commits

1. `docs(features): pr-check-links review`: `docs/features/pr-check-links/review/review.md`,
   `docs/features/pr-check-links/STATE.md`.

Commits realizados: só `docs(features): pr-check-links review`, com este arquivo e o `STATE.md`, enviado ao remoto na branch `feat/pr-check-links`. A revisão não mudou código, então não houve commit de `api`, `app` ou contrato. O orquestrador também tentou aplicar a frase dos dois `fix-checks.md` e a escrita foi recusada de novo.
