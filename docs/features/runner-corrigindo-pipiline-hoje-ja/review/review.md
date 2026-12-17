# Revisão: runner corrige a pipeline da PR

Escopo: `git diff origin/main...HEAD` (46 arquivos, 14 commits) mais as correções desta revisão, que estão no
working tree. A revisão rodou em modo board.

## Branch

`feat/runner-corrigindo-pipiline-hoje-ja`, reutilizada. O nome vem do board (`branchPattern`), então a revisão
não renomeia nem cria outra. Base: `origin/main`, já mergeada sem conflito. Não é branch protegida.
O regex de validação do nome passou (`branch OK`): forma sem `project`, aceita para mudança em vários apps.

## Achados

Nenhum achado é bloqueante.

| Severidade | Onde | Problema | Ação |
|---|---|---|---|
| 🟡 | `apps/api/(shared)/lib/pull-request/pull-request-head-checks.ts:24` | O `catch` da leitura de commit status engolia qualquer `GithubApiError`. Um limite de taxa ou um 5xx do GitHub virava "não há status", o board decidia só com as suítes (podia disparar `/fix-checks` sem ver um status ainda `pending`) e a releitura de 60 s apagava do card os status gravados pelo webhook. | Corrigido: só `kind === "not_found"` (o 403/404 de instalação sem a permissão) cai para as suítes. Os outros erros sobem e os chamadores mantêm o tratamento de antes (`readHeadChecks` devolve `null`, a sync trata como falha de leitura). |
| 🟡 | `apps/api/(shared)/lib/orchestrator/decide.ts:607` | A devolução da tentativa dependia só do `checksReport.pushed` declarado pelo agente. Um agente que empurrasse e informasse `pushed: false` ganharia a tentativa de volta, e o teto por PR deixaria de valer (sobraria só o fusível de 10 por dia). | Corrigido: `settledByUnfixableChecks` também exige que a cabeça da PR no card seja a mesma da tentativa (`headSha === checksAttemptSha`). Se o board já viu um commit novo, a tentativa conta. |
| 🟢 | `.claude/commands/fix-checks.md:23` e `kit/.claude/commands/fix-checks.md:23` | O bloco do modo board dizia "Commit e push na branch do card" sem ressalva, e a regra do modo board diz que toda etapa termina com commit e push. Um agente que seguisse a regra à risca commitaria algo no caso "nada corrigível" e perderia a devolução da tentativa. | Corrigido nos dois arquivos: o commit só acontece quando houve correção, e o caso sem correção é declarado como exceção. |
| 🟢 | `kit/README.md:92` | Faltava vírgula entre `Pull requests: Read and write` e `Commit statuses: Read-only`. | Corrigido. |
| 👁 | `apps/runner/src/session.ts:44` e `:150` | A lista `GH_READ_TOOLS` não é garantia rígida. O frontmatter do `/fix-checks` (como o de todos os comandos do repo) declara `allowed-tools: Bash`, e no modo `skip` o runner roda com `--dangerously-skip-permissions`, em que só as negações valem. O que impede `gh pr merge` ou `gh api -X POST` hoje é a instrução do comando. | Pendência. Negar `gh api` em `deniedTools` quebraria o `/mediate`, que lê comentários com `gh api graphql`. Já era assim antes desta feature. |
| 🟢 | `apps/api/(shared)/lib/orchestrator/orchestrator.ts:246` | `appendUnfixableChecks` grava "A tentativa não contou" sempre que o relatório é válido, mesmo quando o plano não devolveu a tentativa (cabeça mudou, o que agora a correção acima bloqueia). | Pendência. Caso raro; o texto fica impreciso, o estado não. |
| 🟢 | `packages/kanban-contract/src/pullRequest.ts:368` | O status `pending` velho só deixa de segurar o gatilho quando alguém reavalia: um webhook novo ou a releitura que roda quando o board é lido (`tickSafely`, a cada 60 s, até 5 cards). Sem ninguém abrindo o board e sem evento novo, o disparo não acontece. | Pendência, coerente com o desenho atual do gatilho. |
| 🟢 | `apps/api/(shared)/lib/pull-request/pull-request-webhook.ts:358` | Cada evento `status` lê todos os cards do board (`listByBoard`), e a Vercel manda mais de um status por push. É o mesmo custo de `findByPullRequest`, que já fazia isso. | Sem ação. |
| 🟢 | `apps/api/(shared)/lib/pull-request/pull-request-checks.ts:50` | Com mais de 20 checks, o `slice(-20)` descarta primeiro as suítes, porque elas vêm antes dos status no array. | Sem ação; caso extremo. |
| 👁 | `apps/runner/src/session.ts:44` | `gh run view -R outro/repo` lê execuções de outro repositório com o token da pessoa. Só leitura; risco baixo. `gh pr checks --watch` pode prender a sessão até o limite de turnos; o comando não usa. | Registro. |
| ✅ | webhook `status` | A assinatura é conferida na rota antes do parse (`apps/api/app/(routes)/github/webhook/route.ts:124`), o payload passa por `statusEventSchema` (Zod), o board sai do repositório e precisa ter a mesma instalação, e só cards desse board com PR aberta na mesma cabeça recebem o evento. Repositório ou SHA alheio não mexe em card. | |
| ✅ | `checksReport` | `isUnfixableChecksRun` exige gatilho `pr_checks`, `needs_input`, `pushed: false` e lista não vazia. `settleUnfixableChecks` não toca `checksRunsAt`, então o fusível diário conta a run. Uma run refeita por `retry` não devolve a tentativa (lado conservador). Payload limitado a 20 itens de 300 caracteres. | |
| ✅ | `/fix-checks` | Log e descrição de status tratados como dado; sem merge, rebase nem push forçado; sem commit quando nada é corrigível. Kit e repo diferem só no passo dos gates. | |
| ✅ | UI | `CardPullRequest` fica logo abaixo de `CardDetails` no bloco principal nos três modos, e a lateral fica só com o histórico. Nenhuma string nova solta; `in_progress` ganhou rótulo no dicionário. Key da lista de checks inclui `source`. | |
| ✅ | Contrato | `source` e `description` são opcionais em `PullRequestCheck`; o mapper só grava os dois para `source: "status"`; documentos antigos continuam lidos como suíte. `checksReport` é opcional no `completeStageInputSchema`. | |

Segurança: o diff toca webhook do GitHub, contrato dos agentes e runner. A revisão aplicou a `security-audit` em
modo guidance, só por leitura. Os achados confirmados estão na tabela; não há código executado.

## Correções aplicadas

- `apps/api/(shared)/lib/pull-request/pull-request-head-checks.ts`: só a recusa por permissão (`not_found`) faz o
  board seguir sem os commit status.
- `apps/api/(shared)/lib/orchestrator/decide.ts`: a tentativa só volta se a cabeça da PR ainda for a da tentativa.

  ```ts
  return input.checksUnfixable === true &&
      pullRequest !== null &&
      pullRequest.headSha ===
          (pullRequest.checksAttemptSha ?? pullRequest.headSha) &&
      positionStageKey === input.run.stageKey
  ```

- `.claude/commands/fix-checks.md` e `kit/.claude/commands/fix-checks.md`: exceção explícita ao commit por etapa no
  caso sem correção.
- `kit/README.md`: vírgula na lista de permissões.

## Raio de impacto

- `@repo/kanban-contract`: `PullRequestCheck` (campos opcionais novos), `checksSettled` (parâmetro `now` com
  padrão), `MAX_PULL_REQUEST_CHECKS` de 10 para 20, `completeStageInputSchema`. Consumidores: mapper do card,
  `agent-card-view`, `pull-request-checks`, `pull-request-sync`, `decide`, `orchestrator`, `CardPullRequest` no app.
  O runner não lê nenhum desses tipos. O SDK herda o tipo sem mudança.
- `get_card.pullRequest.failedChecks[]` ganha `source` e `description`: campo a mais para os comandos, sem quebra.
- `GithubClient.listCommitStatuses`: os quatro mocks de teste da API foram atualizados no develop.
- Kit: `apply.mjs` copia o `/fix-checks` só se faltar, e o `board.yml` do kit só é copiado se o repositório não
  tiver um. Repositório já importado não liga `onChecksFailed` sozinho.

## Verificar no `/test`

1. Status `pending` velho não segura o gatilho para sempre. Repro: card no estágio de PR com uma suíte `failure` e
   um status `pending` com `at` de mais de 30 minutos atrás no emulador; abrir o board e conferir que o `/fix-checks`
   dispara. Com o `pending` recente, não dispara.
2. Run "nada corrigível" devolve a tentativa e mantém o fusível. Repro: `complete_stage` real (HTTP) numa run
   `pr_checks` com `outcome: needs_input` e `checksReport: { pushed: false, unfixable: [...] }`; conferir no card
   `checksAttempts` decrementado, `checksEscalatedSha` igual à cabeça, `checksRunsAt` intacto, estado
   `waiting_input` e o texto `checksUnfixable` na linha do tempo (esse caminho não tem teste).
3. Mesmo cenário, mas com `pullRequest.headSha` diferente de `checksAttemptSha` no card antes do
   `complete_stage`: a tentativa não pode voltar (correção desta revisão).
4. `complete_stage` com `checksReport` inválido (item sem `reason`, ou 21 itens) responde 400 `VALIDATION_FAILED`.
5. Webhook `status` assinado de um repositório sem board, e de um SHA que não é a cabeça de nenhuma PR aberta:
   resposta `handled: false` e nenhum card alterado. Com o SHA da cabeça: o check aparece no card como `status`.
6. Leitura de status recusada com 403 mantém as suítes; com limite de taxa, o board não decide (sem disparo e sem
   apagar os status gravados). Repro: fake client lançando `GithubApiError("not_found")` e
   `GithubApiError("rate_limited")` em `listCommitStatuses`.
7. Tela do card com PR nos três modos (página inteira, janela lado a lado, painel lateral), claro, escuro e mobile:
   bloco da PR logo abaixo de "Detalhes", histórico sozinho na lateral; sem PR, layout igual ao de antes.
8. Check `source: "status"` com `in_progress` mostra "Em andamento" na tela.
9. `/fix-checks` contra GitHub e Vercel reais e `gh run view` com `sandbox.enabled`: dependem da permissão nova do
   App e do `gh` autenticado; seguem em `docs/PRE-PRODUCTION.md`. Se o ambiente não tiver isso, registrar como não
   executado.

## Lacunas de teste

| Lacuna | Veredito |
|---|---|
| `appendUnfixableChecks` e o repasse de `checksReport`/`trigger` em `agent-tools` sem teste direto (handoff) | Aberta |
| Webhook `status` com `listByBoard` testado com repositório fake, não com Firestore (handoff) | Aberta, cobre-se no item 5 acima |
| Posição do bloco da PR no `CardDetailClient` sem teste de render (handoff) | Aberta, cobre-se no item 7 |
| `listHeadChecks`: 403/404 cai para as suítes, `rate_limited`/`unavailable` sobem | Aberta (nova, pela correção) |
| `planCompletion` com `checksUnfixable` e cabeça diferente da tentativa não devolve a tentativa | Aberta (nova, pela correção) |

## Decisões tomadas sem você

- Branch do board reutilizada, sem renomear (regra do modo board).
- Degradação para "só suítes" restrita à recusa por permissão; erro transitório segue o tratamento antigo.
- Devolução da tentativa condicionada à cabeça não ter mudado, além do `pushed` declarado.
- `gh api` e subcomandos de escrita do `gh` não entraram em `deniedTools`: o `/mediate` usa `gh api graphql`.
  Fica como pendência.
- O texto da linha do tempo para o caso em que a tentativa não voltou ficou como está (caso raro).

## Gates

- `pnpm --filter api typecheck`, `pnpm --filter app typecheck`, `pnpm --filter runner typecheck`,
  `pnpm --filter @repo/kanban-contract typecheck`: sem erro.
- `pnpm check`: 1360 arquivos, sem erro.
- `pnpm --filter api test apiErrorCodes`: 1 arquivo, 2 testes, passou. Nenhum código de erro novo.
- Suíte completa não rodada aqui (é do `/test`). Os números do develop estão no handoff.

## Plano de commits

1. `fix(api): fall back to suites only when commit statuses are not readable`
   `apps/api/(shared)/lib/pull-request/pull-request-head-checks.ts`
2. `fix(api): give the checks attempt back only when the head did not move`
   `apps/api/(shared)/lib/orchestrator/decide.ts`
3. `docs(kit): say that /fix-checks ends without a commit when nothing is fixable`
   `kit/.claude/commands/fix-checks.md`, `kit/README.md`
4. `docs(claude): say that /fix-checks ends without a commit when nothing is fixable`
   `.claude/commands/fix-checks.md`
5. `docs(features): runner-corrigindo-pipiline-hoje-ja review`
   `docs/features/runner-corrigindo-pipiline-hoje-ja/review/review.md`,
   `docs/features/runner-corrigindo-pipiline-hoje-ja/STATE.md`

## Commits realizados

- `c0bba5e1` fix(api): fall back to suites only when commit statuses are not readable
- `3ac93c61` fix(api): give the checks attempt back only when the head did not move
- `ec56fc8e` docs(kit): say that /fix-checks ends without a commit when nothing is fixable
- `8174379b` docs(claude): say that /fix-checks ends without a commit when nothing is fixable
- docs(features): runner-corrigindo-pipiline-hoje-ja review (este arquivo e o `STATE.md`)

Antes de commitar, o orquestrador rodou os cinco arquivos de teste da API ligados às correções
(`orchestratorDecide`, `pullRequestChecks`, `pullRequestSync`, `pullRequestWebhook`, `githubRestClient`):
194 testes passaram. Os commits foram enviados para `origin/feat/runner-corrigindo-pipiline-hoje-ja`
no fim da etapa, pelo disparo do board.
