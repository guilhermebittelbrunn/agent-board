# Revisão: merge pelo board em repositório sem CI

Escopo: `git diff origin/main...HEAD` na branch `feat/pr-merge-without-checks` (37 arquivos, 8 commits do
`/develop` em cima da spec e do plano). A revisão rodou em modo board, dentro de um ciclo, sem perguntas.

## Branch

- Nome: `feat/pr-merge-without-checks`, reutilizada. O board nomeou a branch, então a revisão não renomeia nem
  cria outra.
- Base: `main`, já mergeada na branch. Upstream: `origin/feat/pr-merge-without-checks`.
- Regex do padrão de `.claude/rules/git-commits.md`: passou (`branch OK: feat/pr-merge-without-checks`). Sem
  `project` porque a mudança atravessa contrato, API e app.

## Achados

### 🔴 Bloqueante

Nenhum.

### 🟡 Atenção

Nenhum.

### 🟢 Sugestão / nit

| `arquivo:linha` | Problema | Ação |
|---|---|---|
| `apps/app/.../boards/(components)/BoardCardItem.tsx:71` | A linha da PR no card do quadro usa o `checksSummary` do mapper, que dá `pending` para lista vazia. Com `requireChecks: false` e sem checks, o quadro diz "Checks pendentes" enquanto o detalhe diz "Sem checks" e o card mostra "Sua vez". | Nenhuma. É a decisão D6 do plano e o corte da spec só pede o texto no bloco Checks do detalhe. Fica como pendência registrada. |
| `docs/features/pr-merge-without-checks/develop/handoff.md:3` | Diz que nada foi commitado nem houve branch, mas o `/develop` commitou na branch do card. | Nenhuma. O artefato é da etapa anterior; a revisão não reescreve. |
| `apps/api/(shared)/lib/github/github-sample-repositories.ts:364` | O `board.yml` de exemplo do GitHub falso não traz `requireChecks`, enquanto o kit traz. | Nenhuma. O schema preenche `true`, e o exemplo também não traz outras chaves opcionais. |

### ✅ OK

- Padrão sem mudança de comportamento: `requireChecks` tem `default(true)` no schema
  (`packages/kanban-contract/src/boardConfig.ts:108`), `pullRequestRequiresChecks` lê `?? true`
  (`boardConfig.ts:332`) e `pullRequestActionRefusal` usa `?? true` quando o chamador não passa a opção
  (`pullRequest.ts:709`). O caminho com `true` é o mesmo `summarizeChecks(...) === "success"` de antes.
- Com `false`, só a lista vazia de checks da cabeça libera (`pullRequest.ts:663-668`). Check com falha ou
  `in_progress` cai no `summarizeChecks`, que devolve `failure` ou `pending`, e a recusa continua sendo
  `PULL_REQUEST_CHECKS_NOT_PASSING`. Rascunho e `mergeability` `conflict`/`unknown`/`blocked` recusam antes,
  com `PULL_REQUEST_NOT_MERGEABLE`. Check de uma cabeça antiga não conta, porque o filtro é `headChecks`; o
  teste do contrato cobre esse caso.
- Os três chamadores passam a mesma regra: a rota
  (`apps/api/(shared)/lib/pull-request/pull-request-actions.ts:300`), o botão (`CardPullRequest.tsx:366`) e o
  `readyToMerge` do `cardTurn` (`run.ts:320`). No app, todos os pontos que calculam "Sua vez" recebem a opção:
  `BoardCardItem` (borda), `CardTurnBadge` nas quatro telas que o renderizam (quadro, lista, controles de
  execução, cabeçalho do detalhe), `CardNextStep` e `cardTurnStatus`. O `rg` não achou outro chamador de
  `cardTurn`, `cardTurnStatus` ou `pullRequestActionRefusal("merge", …)` em `apps/` nem no runner.
- "Sem checks" só aparece com a opção desligada e sem check na cabeça (`CardPullRequest.tsx:98-110`). Com a
  opção ligada, a lista vazia continua com "Nenhum check concluído ainda" e o resumo no título só some quando
  não há lista, como antes.
- `diffBoardStages` compara `requireChecks ?? true` (`boardConfigDiff.ts:41`): trocar a opção marca o campo
  `pullRequest` da etapa como alterado, e uma config gravada sem o campo não gera alteração falsa contra uma
  com `true`. A rota de recarga (`apps/api/app/(routes)/boards/[id]/reload/route.ts`) já usa esse diff.
- Nenhum tipo do domínio redefinido fora do contrato: o app importa `pullRequestRequiresChecks` e `headChecks`
  de `@repo/kanban-contract`; o SDK não mudou porque `BoardDTO.config` já é `BoardConfig`.
- i18n: a única copy nova é `cardDetail.pullRequest.checks.none` ("Sem checks"), no arquivo-folha do board.
  Nenhum literal em JSX. Nenhum `error.code` novo.
- Comentários seguem `.claude/rules/code-comments.md`: explicam o porquê (`?? true` para config antiga, cabeça
  atual em `headChecks`) e não citam artefatos do fluxo.
- Spec: o corte de MVP de `specs/features/pr-merge-without-checks.md` foi implementado como escrito (campo no
  bloco `pullRequest` da etapa, regra nos três lugares, texto no bloco Checks, `IMPORT.md` e kit). Sem
  divergência a registrar.
- Kit e docs: `kit/.kanban/board.yml` traz `requireChecks: true` com a orientação de manter `true` em
  repositório com CI; `docs/board/IMPORT.md`, `DECISIONS.md`, `ARCHITECTURE.md` e `kit/README.md` descrevem a
  opção e a branch `feat/qa-pr-no-checks` do GitHub falso.

## Segurança

Análise por leitura, com a skill `security-audit` em modo guidance. A pergunta era se a opção abre um desvio
da trava de merge.

- A opção vem da config gravada do board, lida no servidor (`pull-request-actions.ts:300`). O corpo da rota de
  merge aceita só `expectedHeadSha` (`apps/api/(shared)/validation/pull-request-action.schema.ts`), então o
  cliente não consegue mandar `requireChecks`.
- A config vem do `board.yml` da branch padrão (`reload/route.ts:101`), numa rota com papel `configure`. Uma PR
  que mude o `board.yml` na própria branch não afeta a regra até ser mergeada. Quem consegue pôr `false` na
  branch padrão já tem escrita no repositório.
- A rota de merge continua em `requireBoardApi("trigger")`, com a cabeça conferida contra `expectedHeadSha`
  depois de um sync forçado com o GitHub.
- A proteção de branch do GitHub continua valendo: se o repositório exige checks, a PR chega `blocked` e o
  board recusa antes da regra nova.
- O risco que sobra é o da spec: num repositório com CI e a opção desligada, logo depois de um push a cabeça
  pode ainda não ter suíte (o cliente REST descarta suíte sem check run, `github-rest-client.ts:552`) e o merge
  libera. É decisão de produto documentada no kit e no `IMPORT.md`, não um achado.

Conclusão: sem achado de segurança.

## UI

Revisão por leitura com a skill `web-design-guidelines`, só no bloco Checks de `CardPullRequest.tsx`. A mudança
troca o texto do estado vazio e reaproveita o mesmo `<p className="text-muted-foreground text-sm">` de antes.
Sem elemento interativo novo, sem `aria-*` novo, sem motion (a `review-animations` não se aplica). Sem achado.

## Correções aplicadas

Nenhuma. O diff não tinha problema claro a corrigir.

## Raio de impacto

- `@repo/kanban-contract`: `stagePullRequestSchema` ganhou um campo com padrão; `pullRequestActionRefusal` e
  `cardTurn` ganharam parâmetro opcional; `headChecks` passou a ser exportado. Consumidores: rota de ação da PR
  na API, `CardPullRequest`, `cardTurnStatus`, `BoardCardItem`, `CardNextStep` no app. O runner não usa nenhum
  desses símbolos.
- `CardTurnBadge` e `BoardCardItem` têm a prop `requireChecks` obrigatória; o `tsc` do app confirma que todos
  os pontos de uso passam a prop.
- GitHub falso: branch reservada nova `feat/qa-pr-no-checks`, que devolve lista vazia em `listCheckSuites`.

## Verificar no `/test`

Afirmações do handoff que a leitura não confirma:

1. Fluxo completo no emulador, o de maior risco porque sustenta o corte: board com `requireChecks: false`
   gravado na config, card na etapa de PR com a branch `feat/qa-pr-no-checks`. Repro: abrir o detalhe do card,
   conferir "Sem checks" no bloco Checks, clicar "Marcar como pronta", conferir que "Fazer merge" habilita,
   confirmar o merge e ver o card ir para Concluído.
2. Mesmo board com `requireChecks: true` (ou sem o campo) e a mesma branch: "Nenhum check concluído ainda" e
   "Fazer merge" desabilitado com o motivo de checks. Uma chamada direta a
   `POST /boards/<id>/cards/<slug>/pull-request/merge` com o `expectedHeadSha` certo responde 409
   `PULL_REQUEST_CHECKS_NOT_PASSING`.
3. "Sua vez" no quadro (borda e selo) e na visão Lista para o card do item 1, depois de sair do rascunho. Os
   testes cobrem o cálculo, não o render nas duas telas, e `BoardColumns`/`BoardListView` só têm o `tsc` como
   garantia de que a prop chega.
4. `viewer` vê "Sem checks" e nenhum botão de ação; o merge direto pela rota com sessão de `viewer` segue
   recusado.
5. Recarregar a config trocando `requireChecks` registra a mudança da etapa de PR na linha do tempo; recarregar
   uma config antiga sem o campo, com o mesmo conteúdo, não registra nada. Hoje isso só está provado no
   `diffBoardStages`, não pela rota de recarga.
6. Light, dark e mobile no detalhe do card e no quadro.

## Lacunas de teste

- Sem teste de rota HTTP para a opção: continua aberta, e fora de escopo por decisão do plano. A ação
  (`pullRequestActions.test.ts`) cobre recusa por padrão, merge com a opção desligada e check rodando.
- Sem teste de `BoardColumns` e `BoardListView` repassando `requireChecks`: continua aberta. Só o `tsc` garante.
  O item 3 da lista acima cobre pelo browser.
- Sem teste da rota de recarga com a troca de `requireChecks`: aberta, nova nesta revisão. O item 5 cobre pelo
  emulador; um caso em `diffBoardStages` já existe.

## Decisões tomadas sem pergunta

- Manter a linha da PR no card do quadro com "Checks pendentes" quando não há checks e a opção está desligada
  (decisão D6 do plano; o corte da spec só pede o bloco do detalhe). Regra: `spec`.
- Não acrescentar `requireChecks` ao exemplo do GitHub falso: o padrão do schema já cobre. Regra: `least_impact`.

## Gates estáticos

Rodados nesta revisão, sem `--force`:

- `pnpm --filter @repo/kanban-contract typecheck`: sem erro.
- `pnpm --filter api typecheck`: sem erro.
- `pnpm --filter app typecheck`: sem erro.
- `pnpm check`: 1497 arquivos, nenhuma correção.
- `pnpm --filter api test apiErrorCodes`: 1 arquivo, 2 testes passando.

As suítes de teste não rodaram aqui; os números do handoff (contrato 732, app 1726, api 2322) seguem sem
remedição, porque a revisão não mudou código.

## Plano de commits

A revisão não alterou código. O único commit é o dos artefatos:

1. `docs(features): pr-merge-without-checks`
   - `docs/features/pr-merge-without-checks/review/review.md`
   - `docs/features/pr-merge-without-checks/STATE.md`

Artefato varrido: sem senha, token, chave ou e-mail de pessoa.

Commits realizados: só o `docs(features): pr-merge-without-checks`, que traz este arquivo e o `STATE.md`. Foi enviado
para `origin/feat/pr-merge-without-checks` no fim da etapa.
