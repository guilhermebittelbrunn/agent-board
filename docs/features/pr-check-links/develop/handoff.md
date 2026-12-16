# Handoff do develop: link de cada check da PR

## Blueprint → arquivos

| Item do plano | Arquivos |
|---|---|
| Contrato: campo `url`, `checkLinkOf`, `checkLinkHost`, `findCheckLink`, `isFailureConclusion`, evento `commit_status` com `url`, `commitStatusCheck` | `packages/kanban-contract/src/pullRequest.ts`, `packages/kanban-contract/__tests__/pullRequest.test.ts` |
| Cliente do GitHub: `id` na suíte, `target_url` no status, `listCheckRuns` (REST e fake) | `apps/api/(shared)/lib/github/github-client.ts`, `github-rest-client.ts`, `github-fake-client.ts` |
| Resolver o link da suíte só quando as suítes mudam | `apps/api/(shared)/lib/pull-request/pull-request-head-checks.ts`, `pull-request-sync.ts`, `pull-request-checks.ts` |
| Webhook `status` com `target_url` | `apps/api/(shared)/validation/github-webhook.schema.ts`, `apps/api/(shared)/lib/pull-request/pull-request-webhook.ts` |
| Mapper relê e revalida `url` | `apps/api/(shared)/mappers/card.mapper.ts` |
| Relatório de checks não corrigíveis com link | `apps/api/(shared)/lib/pull-request/pull-request-events.ts`, `apps/api/(shared)/lib/orchestrator/orchestrator.ts` |
| Painel da PR | `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CardPullRequest.tsx` (componente `CheckName`) |
| i18n | `packages/internationalization/translations/apps/app/pages/common/boards.ts` (`cardDetail.pullRequest.checks.open`) |
| Testes | `apps/api/__tests__/{pullRequestHeadChecks,githubRestClient,pullRequestWebhook,cardMapper,orchestratorPullRequest}.test.ts`, `apps/app/__tests__/cardPullRequest.test.tsx`; fixtures com `listCheckRuns` em `boardAccess`, `pullRequestSync`, `pullRequestActions`, `pullRequestChecks`; `cardReadBudget` grava os checks já resolvidos via `listHeadChecks` do fake |

## Contrato

`PullRequestCheck.url?: string | null` (ausente = não resolvido, `null` = sem link, string = `https`). `CardPullRequestDTO` herda o campo; o SDK não mudou. O evento `commit_status` ganhou `url` obrigatório (`string | null`). `GithubCheckSuite` ganhou `id`, `GithubCommitStatus` ganhou `url`, `GithubClient` ganhou `listCheckRuns`; quem monta um `GithubClient` à mão precisa do método novo.

## Códigos de erro

Nenhum novo. A falha ao ler check runs vira o log `pull-request-check-runs-read-failed` e as suítes ficam sem link. Nenhuma entrada nova em `apiErrors`.

## Desvios e pendências

- **Pendente, bloqueado por permissão:** a frase do Passo 5 do `/fix-checks` ("em `check`, use o `name` do item de `failedChecks`, como veio") não foi escrita. O Edit em `.claude/commands/fix-checks.md` e em `kit/.claude/commands/fix-checks.md` foi recusado como escrita em arquivo sensível, e não contornei. Sem a frase o link do relatório só aparece quando o agente já cita o nome exato; o resto sai em negrito, como antes. A linha 86 dos dois arquivos deve ficar: "Cada item leva o nome do check (em `check`, o `name` do item de `failedChecks`, como veio), o motivo e o que a pessoa precisa fazer."
- `pnpm fix` trocou `suites.map(() => undefined)` por `() => {}`, que não tipa. A função `suiteLinks` devolve `[]` quando a leitura falha, e `listHeadChecks` lê `links[index]` como não resolvido.
- `suiteLinks` recebe `{ repo, sha }` num objeto só para respeitar `useMaxParams` do Biome.
- `suiteRunLink` e `storedCheckLink` (mapper) são funções pequenas extraídas por causa de `noNestedTernary`.

## Validação (comandos)

- `pnpm --filter @repo/internationalization typecheck`: sem erro.
- `pnpm --filter api typecheck`, `pnpm --filter app typecheck`, `pnpm --filter @repo/kanban-contract typecheck`: sem erro.
- `pnpm check`: sem erro (1548 arquivos).
- `pnpm --filter api test`: 178 arquivos, 2455 testes passando (inclui `apiErrorCodesTranslated`).
- `pnpm --filter @repo/kanban-contract test`: 805 passando.
- `pnpm --filter app test`: 212 arquivos, 1870 testes passando (rodada final, depois do ajuste de lint).
- Nenhuma asserção de `cardReadBudget` foi afrouxada.

## Telas (design)

Painel da PR: o nome do check vira link com `ExternalLinkIcon`, `title` com o domínio e `aria-label` do dicionário, reaproveitando o estilo do link do título da PR. Estados do painel (sem checks, vazio, lista com e sem link) seguem os do componente atual. Não usei as skills de design além do plano: a mudança é uma linha dentro de uma tela existente, sem token novo. Contraste, truncamento e foco não foram medidos.

## A verificar no `/test`

- Painel no emulador: "Fake CI" com `href` `https://github.com/...`, `target="_blank"`, `rel` com `noopener`, `title="github.com"` e `aria-label` "Abrir o check Fake CI em github.com" (só o teste de componente com jsdom mediu isso).
- Card gravado antes da feature mostra o nome sem link e ganha o link depois de "Verificar agora".
- Light, dark e 390 px: truncamento com o ícone visível, anel de foco, contraste do ícone `text-muted-foreground`.
- Relatório do `/fix-checks` na timeline e commit status real com `target_url`: só com repositório real (coberto por Vitest com mocks).
- Frase do `/fix-checks` (pendência acima) aplicada nos dois arquivos.

## Lacunas de teste

- `listCheckRuns` lê só a primeira página (100); não há teste de repositório com mais de 100 runs.
- Sem teste do fake `listCheckRuns` isolado (coberto indiretamente por `cardReadBudget`).
