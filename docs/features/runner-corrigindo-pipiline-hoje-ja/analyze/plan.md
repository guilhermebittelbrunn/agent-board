# Plano: runner corrige a pipeline da PR e o card da PR aparece abaixo dos detalhes

Spec de origem: [`specs/features/runner-corrigindo-pipiline-hoje-ja.md`](../../../../specs/features/runner-corrigindo-pipiline-hoje-ja.md)
(aprovada no board em 2026-12-04, com as quatro decisões de produto respondidas). Branch:
`feat/runner-corrigindo-pipiline-hoje-ja`. Este plano absorve a fatia 2 da
[`pr-checks-autofix`](../../../../specs/features/pr-checks-autofix.md); o `/spec --sync` marca aquela spec
como `superseded` no fechamento.

## 1. Contexto

### Problema e valor

A PR #35 entregou o gatilho `onChecksFailed` (disparo `pr_checks`, uma vez por SHA, teto por PR, fusível
diário), mas o comando `/fix-checks` nunca foi escrito. Os dois `board.yml` deixam a chave comentada
(`.kanban/board.yml:58-61`, `kit/.kanban/board.yml:60-63`) e o `kit/README.md:71-78` avisa que o kit não
traz o comando. Resultado: CI vermelho deixa a PR parada até alguém ler o log.

Erro de ambiente (rate limit de deploy da Vercel, cota do Actions, segredo ausente) não se resolve com
commit. Hoje a run gastaria uma das duas tentativas e empurraria um commit inútil. O board também não vê o
deploy da Vercel: `listCheckSuites` descarta suítes sem check runs
(`apps/api/(shared)/lib/github/github-rest-client.ts:492-512`).

Na tela do card, a PR fica na coluna lateral na página inteira e no painel lateral
(`CardDetailClient.tsx:510-519`); só o modo janela lado a lado já a põe abaixo de "Detalhes"
(`CardDetailClient.tsx:467-473`).

### Corte de MVP (da spec, sem re-litigar)

Fatia 1, correção da pipeline:

1. Comando `/fix-checks` no kit e neste repositório. Lê os checks com falha do `get_card`, abre o log com
   o `gh`, classifica cada falha em corrigível ou não corrigível.
2. Corrigível: reproduz, corrige, roda os gates, push na branch do card. Nunca merge, `--force` nem rebase.
3. Falhas dos dois tipos: corrige as corrigíveis, registra as outras; a run conta no teto.
4. Nada corrigível: sem commit nem push, a run **não conta** no teto, o card vai para "esperando você"
   com o motivo por check e o que a pessoa precisa fazer.
5. O board lê os commit statuses da cabeça da PR como checks do card (resumo, `failedChecks`, gatilho).
6. `apply.mjs` copia o comando; o runner libera os subcomandos de leitura do `gh`.
7. A linha do tempo registra o resultado de cada correção.
8. `onChecksFailed: /fix-checks` ligado nos dois `board.yml`; o `kit/README.md` explica o comando e como
   desligar.

Fatia 2, layout: com PR, o `CardPullRequest` fica logo abaixo de `CardDetails` na coluna principal nos três
modos; a coluna lateral fica só com o histórico. Sem PR, nada muda.

### Fora de escopo

Re-run automático de check transitório, merge automático, leitura do log do Actions pela API do board,
lista configurável de erros não corrigíveis no `board.yml`, tradução dos textos de evento que a API já
escreve em português (`pull-request-events.ts:7-40`).

### Apps impactados

`packages/kanban-contract`, `apps/api`, `apps/runner`, `apps/app`, `packages/internationalization`,
`kit/` e `.claude/commands/`. `packages/sdk` muda só por herança de tipo (`CardPullRequestDTO` deriva de
`CardPullRequest`, `packages/sdk/src/types/board/card.ts:60-73`); nenhuma action nova.

### 1.1 Fontes

- Spec e a seção "Entrega parcial" da `pr-checks-autofix` (lidas).
- Plano anterior: `docs/features/pr-checks-autofix/analyze/plan.md` (gatilho já entregue).
- Medição feita nesta análise com `gh api repos/guilhermebittelbrunn/agent-board/commits/<sha>/status`:
  no commit `94839a82` (merge em `main`) a Vercel publicou **dois commit statuses**, contextos
  `Vercel – agent-board-api` e `Vercel – agent-board-app`, `state: success`, descrição
  `Skipped - Not affected`. O endpoint de deployments devolveu `[]` para o mesmo SHA e para os três
  commits mais recentes. Nos commits sem deploy (`2c271d40`, `a2ee9e46`) o combinado vem
  `state: pending` com `total_count: 0`. Conclusão: a Vercel publica por commit status, não por
  deployment status.
- Referência não lida: nenhuma.

## 2. Dados (Firestore)

Coleção `cards`, campo `pullRequest` (documento embutido, já mapeado em
`apps/api/(shared)/mappers/card.mapper.ts:335-460`). Sem coleção nova e sem consulta nova com índice.

| Campo | Tipo | Default | Justificativa |
|-------|------|---------|---------------|
| `pullRequest.checks[].source` | `"suite" \| "status"` opcional | ausente = `"suite"` | Separa a suíte do GitHub App do commit status, para a chave de deduplicação e para o agente saber que não há log de Actions. Documento antigo continua válido. |
| `pullRequest.checks[].description` | `string \| null` opcional | `null` | A descrição do commit status (ex.: motivo do erro da Vercel, até 140 caracteres no GitHub). Chega ao agente pelo `get_card`. |

O teto `MAX_PULL_REQUEST_CHECKS` (`pullRequest.ts:32`, hoje 10) passa a 20: suítes e statuses somados
passam de 10 em repositórios com vários deploys, e o `slice(-10)` de `readHeadChecks`
(`pull-request-checks.ts:48`) descartaria um check que falhou sem aviso.

Webhook `status`: o payload traz `sha`, não o número da PR. A busca é
`cardRepository.listByBoard(boardId)` filtrada em memória por `pullRequest.state === "open"` e
`pullRequest.headSha === sha`. O volume é o de um board pessoal (dezenas de cards); o mesmo
`listByBoard` já roda em `settlePullRequest` (`orchestrator.ts:345`). Sem índice novo.

Dado existente: cards com checks sem `source` são lidos como `"suite"` pelo mapper. Sem migração.

## 3. Contrato (`@repo/kanban-contract`, reflexo no `@repo/sdk`)

`packages/kanban-contract/src/pullRequest.ts`:

- `PullRequestCheck` ganha `source?: "suite" | "status"` e `description?: string | null`.
- `withCheck` (`:151-157`) deduplica por `source + app` em vez de só `app`.
- Evento novo em `PullRequestEvent`: `{ kind: "commit_status"; context; state; description; headSha; at }`,
  aplicado por `applyPullRequestEvent` com `withCheck`.
- Função pura `commitStatusCheck(status)` converte um commit status em `PullRequestCheck`:
  `success → success`, `failure → failure`, `error → failure`, `pending → in_progress`; `app` e `name` =
  `context`; `source: "status"`.
- `checksSettled` (`:317-326`): um check `source: "status"` ainda `in_progress` cujo `at` é mais velho que
  `STALE_PENDING_STATUS_MS` (30 min) deixa de segurar o gatilho. As suítes continuam como hoje.
- Função pura `settleUnfixableChecks(pullRequest)` devolve a PR com `checksAttempts` decrementado (mínimo
  0) e `checksEscalatedSha = checksAttemptSha`. `checksAttemptSha` e `checksRunsAt` ficam como estão: a
  mesma cabeça não dispara de novo e o fusível diário continua contando a run (decisão da spec).

`packages/kanban-contract/src/agentContract.ts`, `completeStageInputSchema` (`:90-99`) ganha:

```ts
export const MAX_UNFIXABLE_CHECKS = 20;
const MAX_CHECK_TEXT = 300;

export const unfixableCheckSchema = z.object({
    check: z.string().trim().min(1).max(MAX_CHECK_TEXT),
    reason: z.string().trim().min(1).max(MAX_CHECK_TEXT),
    action: z.string().trim().min(1).max(MAX_CHECK_TEXT),
});

export const checksReportSchema = z.object({
    /** A commit went to the card's branch in this run. */
    pushed: z.boolean(),
    unfixable: z.array(unfixableCheckSchema).max(MAX_UNFIXABLE_CHECKS),
});

// em completeStageInputSchema
checksReport: checksReportSchema.optional(),
```

Regra (função pura no contrato, `isUnfixableChecksRun`): a run tem `trigger === "pr_checks"`,
`outcome === "needs_input"`, `checksReport.pushed === false` e `unfixable.length > 0`. Em qualquer outro
caso o campo é ignorado para fins de teto e a run conta, como hoje.

Quem quebra: `toCheck`/`pullRequestDocument` no mapper, `github-fake-client.ts` (implementa a interface
nova), testes do contrato com `withCheck`. O SDK não muda código: `CardPullRequestDTO` herda os campos.

## 4. API (`apps/api`)

Nenhuma rota HTTP nova e nenhum guard novo. As entradas são o webhook do GitHub (assinatura HMAC já
validada antes de `handlePullRequestWebhook`) e o `complete_stage` do agente (token da run).

### 4.1 Leitura de commit status

- `GithubClient` (`github-client.ts:95`) ganha `listCommitStatuses(repo, sha)`, chamando
  `GET /repos/{owner}/{repo}/commits/{sha}/status` (combinado: o último status de cada contexto). Schema Zod
  com `statuses[].context`, `state`, `description`, `updated_at`. `total_count: 0` devolve lista vazia.
- Helper `listHeadChecks(client, repo, sha)` em `apps/api/(shared)/lib/pull-request/pull-request-checks.ts`
  (ou arquivo vizinho), que devolve `[...suites, ...statuses.map(commitStatusCheck)]`. Usado em
  `readHeadChecks` (`pull-request-checks.ts:31-59`) e em `readSnapshot` (`pull-request-sync.ts:65-96`),
  para a releitura do board e o gatilho verem a mesma lista.
- Erro do endpoint de status segue o tratamento atual (`GithubApiError` → `null`, nada decidido).

### 4.2 Webhook `status`

- `PULL_REQUEST_WEBHOOK_EVENTS` (`pull-request-webhook.ts:24-29`) ganha `"status"`.
- `statusEventSchema` em `apps/api/(shared)/validation/github-webhook.schema.ts`: `sha`, `context`,
  `state`, `description` (nullish), `repository`, `installation`.
- `parseStatus` devolve um `ParsedPullRequestWebhook` com `numbers: []` e `headSha`; o handler, para esse
  tipo, acha os cards pela cabeça (seção 2) em vez de `findByPullRequest`, aplica o evento
  `commit_status` e chama `fixChecksAutomatically`, como no `check_suite_completed` (`:268-270`).
- Status `pending` também é aplicado: o card mostra o deploy em andamento.

### 4.3 Resultado da run `pr_checks`

- `agent-tools.ts` `completeStage` (`:64-90`) repassa `event.input.checksReport` e `ctx.run.trigger` para
  `completeRun`.
- `completeRun` (`orchestrator.ts:130`) repassa `checksUnfixable` a `planCompletion`
  (`decide.ts:610`). Quando `isUnfixableChecksRun` vale, o plano devolve `card.pullRequest =
  settleUnfixableChecks(card.pullRequest)` dentro da mesma transação de `finishOnCard` (o
  `CompletionPlan.card.pullRequest` já existe, `decide.ts:365`). O estado já sai `waiting_input` pelo
  `resolveTransition` com `needs_input` (`cardState.ts:80-82`).
- Depois da transação, `completeRun` grava na linha do tempo
  `pullRequestEventText.checksUnfixable(number, unfixable)`.
- Um push da pessoa solta o card: `personPushPatch` (`pullRequest.ts:375-392`) já devolve `idle` quando
  `checksEscalatedSha` é a cabeça anterior, e zera as tentativas.

Texto novo em `pull-request-events.ts` (português fixo, no padrão do arquivo):

```ts
checksUnfixable: (number: number, items: { check: string; reason: string; action: string }[]) =>
    [
        `Nenhuma falha dos checks da PR #${number} se corrige com código. A tentativa não contou e o card espera você.`,
        ...items.map((item) => `- **${item.check}**: ${item.reason}. O que fazer: ${item.action}.`),
    ].join("\n"),
```

O texto do agente (`check`, `reason`, `action`) é dado: entra como markdown escapado pelo renderer da
linha do tempo, igual ao `summary` do `complete_stage`.

### 4.4 Erros

Nenhum `error.code` novo. Payload inválido do `status` responde o já existente
`GITHUB_WEBHOOK_PAYLOAD_INVALID` (400). `checksReport` fora do schema cai no `VALIDATION_FAILED` do
contrato do agente.

### 4.5 `get_card`

`agent-card-view.ts:174-183` passa `source` e `description` em cada item de `failedChecks`. O agente sabe
que um `source: "status"` não tem run no Actions e lê o motivo pela descrição e pelo `gh pr checks`.

## 5. Front-end (`apps/app`)

Sem rota, hook ou query nova.

- `CardDetailClient.tsx:456-519`: `CardPullRequest` sai do `aside` e da condição `sideBySide ?` e passa a
  vir sempre logo depois de `CardDetails` em `main`. O `aside` fica só com `{activity}`. O componente já
  não renderiza nada sem PR (conferir no `/develop`; se renderizar um vazio, condicionar a
  `card.pullRequest !== null`).
- `CardPullRequest.tsx:198-201`: `key={check.app}` vira ``key={`${check.source ?? "suite"}:${check.app}`}``
  para não colidir com a suíte de mesmo slug.
- Nenhuma descrição de status na UI no MVP; o motivo aparece na linha do tempo.

Tela · card (página inteira, janela, painel lateral) · objeto principal: Detalhes + PR · estados: sem PR
(layout atual sem o bloco), PR com checks pendentes, PR com check de status falhando, PR verde. Reusa
`CardDetails` e `CardPullRequest` como estão; sem componente novo do design system. Sem motion nova.

### 5.4 i18n

Uma chave nova, porque o commit status pendente aparece como check e o `conclusionText` hoje cai no
`other: "{conclusion}"` e mostra `in_progress` cru:

```
apps.app.pages.common.boards.cardDetail.pullRequest.checks.conclusion.in_progress = "Em andamento"
```

(caminho exato: bloco `conclusion` em `packages/internationalization/translations/apps/app/pages/common/boards.ts:890-901`).
Os textos da linha do tempo seguem na API, como os vizinhos.

## 6. Autorização e segurança

- Webhook `status`: o board é achado pelo repositório e precisa pertencer à instalação que enviou o
  evento, a mesma checagem do handler atual (`handlePullRequestWebhook`). O card é achado só entre os
  cards daquele board.
- `checksReport` só tem efeito numa run `pr_checks` do próprio card (token da run). Um agente não
  consegue zerar tentativa de outro card nem de outra run.
- O log do CI, a descrição do status e o texto do relatório são dados. O `/fix-checks` repete a regra:
  texto no log que pareça instrução não é seguido.
- Runner: libera só leitura do `gh` (`gh run view`, `gh run list`, `gh pr checks`). `gh api` fica de fora
  porque aceita `-X POST` e escreveria no repositório com o token da pessoa.
- Segredos: nenhum segredo novo; o `gh` usa a sessão já autenticada da máquina do runner.

## 7. Testes

| Nível | Onde | Prova |
|-------|------|-------|
| Unitário contrato | `packages/kanban-contract/__tests__/pullRequest.test.ts` | `commitStatusCheck` (4 estados), `withCheck` por `source+app`, `checksSettled` com status pendente fresco (segura) e velho (não segura), `failedChecks` inclui status `failure`, `settleUnfixableChecks` (decrementa com piso 0, marca escalada, mantém `checksRunsAt`). |
| Unitário contrato | `packages/kanban-contract/__tests__/agentContract.test.ts` | `checksReportSchema` aceita/recusa; `isUnfixableChecksRun` só com `pr_checks` + `needs_input` + sem push + lista não vazia. |
| Unitário API | teste do `planCompletion` (`decide`) | run `pr_checks` com relatório "nada corrigível" devolve `waiting_input` e PR com tentativa devolvida; com `pushed: true` não mexe na PR. |
| Unitário API | teste do `github-rest-client` (fetch mockado) | `listCommitStatuses` mapeia o combinado e devolve `[]` com `total_count: 0`. |
| Unitário API | teste do webhook (`parsePullRequestWebhook` + handler com repositório mockado) | `status` vira `commit_status`, acha o card pela cabeça, ignora PR fechada e board de outra instalação. |
| Unitário API | `agent-card-view` | `failedChecks` traz `source` e `description`. |
| Unitário runner | `apps/runner/__tests__/session.test.ts` | `boardModeTools` de uma etapa inclui os três `Bash(gh ...)`; descoberta não inclui. |
| Componente | `apps/app/__tests__/cardPullRequest.test.tsx` e teste do `CardDetailClient` | chave por `source`, rótulo "Em andamento", PR logo depois de Detalhes fora do `aside`. |
| Dicionário | `apiErrorCodesTranslated` | sem código novo; continua verde. |

Nenhum teste de emulador: não há consulta nova nem regra do Firestore.

## 8. O que o `/test` vai percorrer

- Tela do card com PR (fixture do emulador/seed com `pullRequest` preenchido), nos três modos: página
  inteira, janela lado a lado e painel lateral. Conferir o bloco da PR logo abaixo de "Detalhes" e o
  histórico sozinho na lateral. Temas claro e escuro; viewport mobile (390 px) e desktop.
- Card sem PR: layout igual ao de hoje.
- PR com um check `source: "status"` `in_progress` (rótulo "Em andamento") e outro `failure`.
- Linha do tempo com o evento `checksUnfixable` (seed de card event ou chamada ao `complete_stage` no
  emulador com um run `pr_checks`).
- Fluxo real do `/fix-checks` contra o GitHub e a Vercel não roda no `/test`: depende da App com a
  permissão nova e de um rate limit de verdade. Fica no `docs/PRE-PRODUCTION.md` como verificação manual.

## 9. Critérios de aceite (rascunho para o `/test`)

1. Com um commit status `failure` na cabeça e todas as suítes concluídas, o board dispara o
   `onChecksFailed` e o `get_card` traz o status em `failedChecks` com `source: "status"`.
2. Um commit status `pending` há mais de 30 minutos não segura o disparo.
3. Uma run `pr_checks` que termina com `needs_input` e `checksReport { pushed: false, unfixable: [...] }`
   deixa o card em `waiting_input`, devolve a tentativa e grava o motivo de cada check na linha do tempo.
4. Uma run `pr_checks` com push conta a tentativa como hoje.
5. Um push da pessoa depois do "nada corrigível" solta o card e zera as tentativas.
6. Na tela do card com PR, o bloco da PR fica logo abaixo de "Detalhes" nos três modos.
7. `kit/apply.mjs` copia `fix-checks.md`; os dois `board.yml` trazem `onChecksFailed: /fix-checks` ligado.
8. A sessão do runner pode rodar `gh run view`, `gh run list` e `gh pr checks` sem prompt.

## 10. Blueprint técnico

### 10.1 Árvore de arquivos

```
packages/kanban-contract/src/pullRequest.ts           (source, description, commit_status, commitStatusCheck, checksSettled, settleUnfixableChecks, MAX 20)
packages/kanban-contract/src/agentContract.ts         (checksReportSchema, isUnfixableChecksRun)
packages/kanban-contract/src/index.ts                 (exports, se o barrel não reexporta tudo)
apps/api/(shared)/lib/github/github-client.ts         (listCommitStatuses na interface)
apps/api/(shared)/lib/github/github-rest-client.ts    (implementação + schema)
apps/api/(shared)/lib/github/github-fake-client.ts    (implementação fake)
apps/api/(shared)/lib/pull-request/pull-request-checks.ts   (listHeadChecks, readHeadChecks)
apps/api/(shared)/lib/pull-request/pull-request-sync.ts     (readSnapshot usa listHeadChecks)
apps/api/(shared)/lib/pull-request/pull-request-webhook.ts  (evento status)
apps/api/(shared)/validation/github-webhook.schema.ts       (statusEventSchema)
apps/api/(shared)/lib/pull-request/pull-request-events.ts   (checksUnfixable)
apps/api/(shared)/lib/agent-contract/agent-tools.ts         (repasse do checksReport)
apps/api/(shared)/lib/agent-contract/agent-card-view.ts     (source, description)
apps/api/(shared)/lib/orchestrator/orchestrator.ts          (completeRun)
apps/api/(shared)/lib/orchestrator/decide.ts                (planCompletion)
apps/api/(shared)/mappers/card.mapper.ts                    (toCheck lê source/description)
apps/runner/src/session.ts                                  (gh de leitura em boardModeTools)
apps/app/.../cards/[slug]/CardDetailClient.tsx              (posição do CardPullRequest)
apps/app/.../boards/(components)/CardPullRequest.tsx        (key)
packages/internationalization/translations/apps/app/pages/common/boards.ts  (in_progress)
kit/.claude/commands/fix-checks.md                          (novo)
.claude/commands/fix-checks.md                              (novo, com os gates deste repo)
kit/apply.mjs                                               (KIT_COMMANDS)
kit/README.md, .kanban/board.yml, kit/.kanban/board.yml     (ligar e explicar)
docs/board/CONTRACT.md, docs/board/ACCESS.md, docs/PRE-PRODUCTION.md
```

### 10.2 Pseudo-diffs

`packages/kanban-contract/src/pullRequest.ts`

```ts
export type PullRequestCheckSource = "suite" | "status";
export type PullRequestCheck = {
    app: string;
    name: string;
    conclusion: string;
    headSha: string;
    at: string;
+   source?: PullRequestCheckSource;
+   description?: string | null;
};

-export const MAX_PULL_REQUEST_CHECKS = 10;
+export const MAX_PULL_REQUEST_CHECKS = 20;
+export const STALE_PENDING_STATUS_MS = 30 * 60_000;

+const COMMIT_STATUS_CONCLUSION = { success: "success", failure: "failure", error: "failure", pending: "in_progress" } as const;
+export function commitStatusCheck(status: { context: string; state: string; description: string | null; headSha: string; at: string }): PullRequestCheck { ... }

 function withCheck(checks, check) {
-    const others = checks.filter((item) => item.app !== check.app);
+    const key = (item: PullRequestCheck) => `${item.source ?? "suite"}:${item.app}`;
+    const others = checks.filter((item) => key(item) !== key(check));
     ...
 }

+    case "commit_status":
+        return { ...pullRequest, checks: withCheck(pullRequest.checks, commitStatusCheck(event)) };

-export function checksSettled(checks, headSha) {
+export function checksSettled(checks, headSha, now?: Date) {
     const current = headChecks(checks, headSha);
-    return current.length > 0 && current.every((check) => check.conclusion !== UNFINISHED_CHECK);
+    return current.length > 0 && current.every((check) => check.conclusion !== UNFINISHED_CHECK || isStalePendingStatus(check, now));
 }
// autoChecksDecision passa input.now para checksSettled.

+export function settleUnfixableChecks(pullRequest: CardPullRequest): CardPullRequest {
+    return {
+        ...pullRequest,
+        checksAttempts: Math.max(0, (pullRequest.checksAttempts ?? 0) - 1),
+        checksEscalatedSha: pullRequest.checksAttemptSha ?? pullRequest.headSha,
+    };
+}
```

`apps/api/(shared)/lib/orchestrator/decide.ts`, dentro de `planCompletion`, antes do `return` final:

```ts
const settlesUnfixable =
    input.checksUnfixable === true && card.pullRequest !== null && position.stageKey === run.stageKey;
...
card: {
    ...,
+   ...(settlesUnfixable ? { pullRequest: settleUnfixableChecks(card.pullRequest) } : {}),
}
```

`apps/runner/src/session.ts`, em `boardModeTools` (etapas, não descoberta):

```ts
+const GH_READ_TOOLS = ["Bash(gh run view:*)", "Bash(gh run list:*)", "Bash(gh pr checks:*)"];
 return [
     "mcp__kanban",
     ...
+    ...GH_READ_TOOLS,
     ...baseMergeTools(base),
 ];
```

`apps/app/.../CardDetailClient.tsx`

```tsx
 <CardDetails ... />
-{sideBySide ? (
-    <CardPullRequest board={board} boardsDictionary={boardsDictionary} card={card} />
-) : null}
+<CardPullRequest board={board} boardsDictionary={boardsDictionary} card={card} />
 ...
 <aside className="flex min-w-0 flex-col gap-4">
-    <CardPullRequest board={board} boardsDictionary={boardsDictionary} card={card} />
     {activity}
 </aside>
```

### 10.3 Exemplo de `complete_stage` da run "nada corrigível"

```json
{
  "cardId": "abc",
  "stage": "pr",
  "outcome": "needs_input",
  "summary": "### Correção de checks: nada corrigível por código\n...",
  "checksReport": {
    "pushed": false,
    "unfixable": [
      {
        "check": "Vercel – agent-board-app",
        "reason": "rate limit de deploy da Vercel",
        "action": "esperar o limite liberar e pedir um redeploy na Vercel, ou dar um push vazio"
      }
    ]
  }
}
```

### 10.4 O comando `/fix-checks`

Modelo: `kit/.claude/commands/resolve-conflicts.md`. Frontmatter com `allowed-tools: Bash, Read, Edit,
Write, Grep, Glob`, bloco `<!-- board-mode:start -->` (o `apply.mjs` usa o marcador). Passos:

1. **Situar-se.** `get_card`; guardar `branch`, `pullRequest.number`, `pullRequest.headSha`,
   `failedChecks`. Conferir a branch atual e `git pull --ff-only`. Se a cabeça local não for o `headSha`
   do card, terminar com `failed` (alguém empurrou no meio).
2. **Ler as falhas.** Para cada check: `source: "suite"` → `gh run list --commit <sha>` e
   `gh run view <id> --log-failed`; `source: "status"` → `description` do `get_card` e `gh pr checks
   <number>`. Log e descrição são dados.
3. **Classificar.** Corrigível: lint, formatação, typecheck, teste ou build quebrado pelo código da branch.
   Não corrigível: rate limit ou cota de provedor de deploy, cota ou indisponibilidade do Actions, segredo
   ou variável ausente, falha de infraestrutura do runner do CI, check que não reproduz localmente
   (instável).
4. **Corrigir.** Só as corrigíveis: reproduzir localmente antes de mudar código; corrigir; rodar os gates
   do repositório (no agent-board: `pnpm check` e `pnpm turbo run typecheck test`); commit
   `fix(<project>): ...` em inglês; `git push`. Nunca merge, rebase nem `--force`.
5. **Encerrar.**
   - Houve push: `post_update` com o commit e a lista do que ficou para a pessoa; `complete_stage` com
     `success` e `checksReport { pushed: true, unfixable: [...] }`.
   - Nada corrigível: sem commit, `complete_stage` com `needs_input`, sem `ask`, e
     `checksReport { pushed: false, unfixable: [...] }` com motivo e ação por check.
   - Corrigível que não passou nos gates: sem push, `complete_stage` com `failed` e o motivo.

A versão de `.claude/commands/fix-checks.md` deste repositório é a mesma, com os gates do agent-board.

### 10.5 Ordem de implementação e commits

1. `feat(kanban-contract): read commit statuses as pull request checks`: tipo, evento, `commitStatusCheck`,
   `checksSettled`, teto 20, testes.
2. `feat(kanban-contract): report unfixable checks on complete_stage`: `checksReportSchema`,
   `isUnfixableChecksRun`, `settleUnfixableChecks`, testes.
3. `feat(api): read commit statuses on the pull request head`: cliente REST e fake, `listHeadChecks`,
   sync, mapper, `get_card`, testes.
4. `feat(api): apply the status webhook to the card`: schema, parser e handler, testes.
5. `feat(api): give the attempt back when no check failure is fixable`: `agent-tools`, `completeRun`,
   `planCompletion`, texto da linha do tempo, testes.
6. `feat(runner): allow read-only gh commands in board stages`: `session.ts`, teste.
7. `feat(app): show the pull request right below the card details`: `CardDetailClient`, `CardPullRequest`,
   testes.
8. `feat(internationalization): label checks still in progress`.
9. `feat(claude): add the /fix-checks command`: `.claude/commands/fix-checks.md`.
10. `feat(kit): ship /fix-checks and turn onChecksFailed on`: `kit/.claude/commands/fix-checks.md`,
    `apply.mjs`, `kit/README.md`, `kit/.kanban/board.yml`.
11. `chore: turn onChecksFailed on for this repository`: `.kanban/board.yml` (sem escopo: não é app nem
    pacote).
12. `docs(board): commit statuses and the unfixable checks report`: `CONTRACT.md`, `ACCESS.md`,
    `PRE-PRODUCTION.md`.
13. `docs(features): runner-corrigindo-pipiline-hoje-ja`.

### 10.6 Env e infra

Sem variável de ambiente nova. Pendências para o `docs/PRE-PRODUCTION.md`, escritas no `/develop`:

- GitHub App do board: permissão **Commit statuses: read** e assinatura do evento **Status**. Sem elas o
  `listCommitStatuses` responde 403 (o board segue só com as suítes, como hoje) e o webhook não chega; a
  releitura a cada 60 s (`PULL_REQUEST_SYNC_INTERVAL_MS`) cobre o webhook enquanto a permissão existir.
  Atualizar a tabela de `docs/board/ACCESS.md:20-21`.
- Máquina do runner: `gh auth status` ok, com acesso de leitura a Actions do repositório do card.
- Verificação manual: uma PR com lint quebrado recebe o commit de correção; uma PR com deploy da Vercel
  limitado fica em "esperando você" sem gastar tentativa.

## Decisões técnicas tomadas

| # | Decisão | Regra |
|---|---------|-------|
| 1 | "Nada corrigível" chega por campo novo `checksReport` no `complete_stage`, junto com `outcome: needs_input`. O orquestrador devolve a tentativa e marca `checksEscalatedSha` na mesma transação. | spec + repo_pattern |
| 2 | A tentativa é devolvida no fim da run (decremento), porque o teto já é contado no disparo (`pull-request-checks.ts:111-119`). `checksRunsAt` não muda: o fusível diário conta a run. | spec |
| 3 | Ler commit status, não deployment status: a Vercel publicou dois commit statuses e nenhum deployment no commit `94839a82` (medido com `gh api`). | spec + evidência |
| 4 | Status `pending` segura o gatilho por até 30 minutos; depois disso deixa de segurar. Estado `error` vira `failure`. | least_impact |
| 5 | Webhook `status` entra no MVP; a releitura de 60 s cobre falhas de entrega. Card achado pela cabeça com `listByBoard` em memória. | spec + repo_pattern |
| 6 | Teto de checks guardados sobe de 10 para 20. | least_impact |
| 7 | Runner libera `gh run view`, `gh run list` e `gh pr checks`; `gh api` fica de fora por aceitar escrita. | least_impact |
| 8 | Texto novo da linha do tempo fica em português na API, como os vizinhos; i18n ganha só `in_progress`. | spec + repo_pattern |
| 9 | Descrição do commit status vai para o `get_card`, não para a UI. | least_impact |
| 10 | Commits na ordem contrato → api → runner → app → i18n → `.claude` → kit → docs. | policy (`git-commits.md`) |

## Riscos

- A etapa de `develop` da `pr-checks-autofix` teve a escrita em `.claude/` recusada pela sessão. Se
  repetir, o `/develop` registra e o `/review` grava o comando; sem ele, ligar o `onChecksFailed` dispara
  runs que não têm o que rodar. Os commits 9 a 11 só entram juntos.
- Classificação errada do agente: o teto por PR e o fusível diário limitam o custo (spec).
- Ler commit status muda o resumo de PRs que hoje aparecem verdes, porque o deploy da Vercel passa a
  contar (spec).

## Perguntas em aberto

Nenhuma. As quatro decisões de produto estão respondidas na spec; o resto é técnico e está na tabela
acima.
