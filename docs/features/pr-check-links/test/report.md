# Relatório de teste: link de cada check da PR

Branch `feat/pr-check-links` (não protegida). Nenhuma falha de teste e nenhum defeito de código encontrado. A
validação visual não foi executada: o painel da PR não é alcançável no emulador (ver abaixo), então três
critérios ficam 🔒.

## Cobertura

| Comando | Resultado |
|---|---|
| `pnpm --filter app test` | 212 arquivos, 1871 testes, passou (1 a mais que o handoff: o teste novo) |
| `pnpm --filter api test` | 178 arquivos, 2455 testes, passou (inclui `apiErrorCodesTranslated`) |
| `pnpm --filter @repo/kanban-contract test` | 39 arquivos, 805 testes, passou |
| `pnpm --filter @repo/internationalization test` | 4 arquivos, 33 testes, passou |
| `pnpm --filter app typecheck`, `pnpm --filter api typecheck` | sem erro |
| `pnpm check` | 1548 arquivos, sem erro |
| `pnpm test` (root, JDK 21 via `JAVA_HOME` do `openjdk@21`) | 12 de 14 tasks ok; `api#test:emulator` falhou |
| `pnpm stack:run pnpm --filter api test:emulator` | 18 arquivos, 205 testes, passou |

O `api#test:emulator` do `pnpm test` falhou por ambiente, não por código: a mensagem do script diz que só um
dos emuladores de Firestore e Storage responde nas portas fixas, ou seja, há um `pnpm emulators` de outro
processo na máquina. Não encerrei esse processo. Repeti a suíte na pilha própria (`stack:run`) e ela passou
com 205 testes. Não usei `--force`; o cache do turbo não entrou em dúvida.

Teste criado: `apps/app/__tests__/specMarkdown.test.tsx`, caso "draws a bold link whose text has escaped
brackets without the backslashes" (15 testes no arquivo, passou). Nível barato (componente, jsdom).

## Decisões de custo

- Nenhum teste da faixa cara criado. Rotas e módulos tocados já tinham teste unitário com mock que prova o
  comportamento (`pullRequestHeadChecks`, `githubRestClient`, `pullRequestWebhook`, `cardMapper`,
  `orchestratorPullRequest`, `cardPullRequest`, contrato). Não houve `where`, regra ou índice novo no
  Firestore, então o emulador não é o objeto de nenhum teste novo.
- O único teste novo fecha a lacuna da renderização do markdown, que o jsdom prova sem browser.

## Verificar no `/test` (lista do review)

1. Link do "Fake CI" no painel: 🔒 não verificável no browser. Só o jsdom confirma `href`, `target`, `rel`,
   `title` e `aria-label` (`cardPullRequest`, passou nesta rodada). O fake do GitHub é montado no servidor da
   API, mas chegar a um card com PR exige importar um board, e a importação pede login pelo GitHub, que o
   emulador não oferece (mesma barreira registrada em `pr-checks-autofix`). Além disso o backlog de exemplo
   não tem spec com o slug da branch `feat/qa-pr-checks-failing`.
2. Card antigo ganha o link: 🔒 no emulador. Em unit, confirmado: `toCheck` preserva `url` ausente, e
   `pullRequestHeadChecks` lê `check-runs` quando o link ainda não foi resolvido.
3. Link some entre webhook de suíte e a sincronização: 🔒 no emulador. Em unit, confirmado nos dois lados
   (contrato grava sem `url`; sincronização resolve).
4. Light, dark e 390 px: 🔒, não medido. Sem screenshot nesta etapa.
5. Relatório na timeline: renderização confirmada por teste de componente novo (colchete escapado vira texto
   sem barra, link em nova aba com `noopener`). A timeline real: 🔒.

## Evidências e2e

Pilha subida com `pnpm stack:up` nas portas app 55458, API 55459, Auth 55460, Firestore 55461, Storage 55463
(a saída do `stack:down` lista 55458 a 55465). A tentativa de chegar ao painel parou na importação do board.
Nenhum print foi tirado, então nada foi enviado com `agent-board-upload`. `pnpm stack:down` terminou com
código 0 e conferi com `lsof` que as portas 55458, 55459, 55460, 55461 e 55463 não escutam mais.

## Qualidade visual (Impeccable)

Não executada: sem tela renderizada. Fica para quando existir um card com PR no emulador ou num ambiente com
repositório real.

## Lacunas herdadas

- `listCheckRuns` com mais de 100 runs: **continua aberta** (decisão `least_impact`).
- Teste isolado do `listCheckRuns` do fake: **continua aberta**, coberta de forma indireta por
  `cardReadBudget`, que passou sem asserção afrouxada.
- Renderização no `SpecMarkdown` de nome com colchete escapado dentro de negrito: **fechada** pelo teste novo.
- Frase do Passo 5 nos dois `fix-checks.md` (linha 86): **continua aberta**. Tentei o `Edit` em
  `.claude/commands/fix-checks.md` e a permissão recusou de novo; não contornei e não tentei o espelho em
  `kit/`. Texto a aplicar: "Cada item leva o nome do check (em `check`, o `name` do item de `failedChecks`,
  como veio), o motivo e o que a pessoa precisa fazer."
- Nova, aberta: sem seed de card com PR no emulador, nenhuma feature de PR consegue validação visual. Uma
  spec de exemplo com o slug `qa-pr-checks-failing` em `github-sample-repositories.ts` e uma forma de
  importar board sem GitHub resolveriam isso.

## Cross-check

Papéis no board não mudam (nenhuma rota nova nem guard novo). Conferir quando houver ambiente: light, dark e
390 px no painel da PR.

## Estado de dev alterado

Só o emulador da pilha própria, já derrubado. Nenhuma conta em projeto real; nada para
`docs/PRE-PRODUCTION.md`. O `firebase.test-stack.json` e o `.test-stack/` são gerados pelo `stack:up`.
